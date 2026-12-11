import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import { ProfilePhotoUpload } from "./profile-photo-upload";

const mocks = vi.hoisted(() => ({
  upload: vi.fn(),
  remove: vi.fn(),
  toastError: vi.fn(),
  toastSuccess: vi.fn(),
}));

vi.mock("sonner", () => ({ toast: { error: mocks.toastError, success: mocks.toastSuccess } }));
vi.mock("@/lib/supabase/client", () => ({ createClient: () => ({}) }));
vi.mock("@jits/shared/api/profile-photo", () => ({
  uploadProfilePhoto: mocks.upload,
  removeProfilePhoto: mocks.remove,
}));

beforeEach(() => vi.clearAllMocks());

function pick(file: File) {
  fireEvent.change(screen.getByTestId("profile-photo-input"), { target: { files: [file] } });
}

describe("ProfilePhotoUpload", () => {
  it("shows initials and Add photo without a photo", () => {
    render(<ProfilePhotoUpload athleteId="a1" displayName="Ana Silva" profilePhotoUrl={null} />);
    expect(screen.getAllByRole("button", { name: "Add photo" })).toHaveLength(2);
    expect(screen.queryByRole("button", { name: "Remove" })).toBeNull();
    expect(screen.queryByRole("img")).toBeNull();
  });

  it("uploads the picked file with the current value and shows the new photo", async () => {
    mocks.upload.mockResolvedValue({ ok: true, profilePhotoUrl: "a1/profile.png?v=9" });
    const onPhotoChange = vi.fn();
    render(
      <ProfilePhotoUpload
        athleteId="a1"
        displayName="Ana"
        profilePhotoUrl="https://lh3.googleusercontent.com/a/x=s96-c"
        onPhotoChange={onPhotoChange}
      />,
    );
    const file = new File(["x"], "me.png", { type: "image/png" });
    pick(file);
    await waitFor(() => expect(onPhotoChange).toHaveBeenCalled());
    expect(mocks.upload).toHaveBeenCalledWith(expect.anything(), {
      athleteId: "a1",
      body: file,
      contentType: "image/png",
      size: 1,
      previous: "https://lh3.googleusercontent.com/a/x=s96-c",
    });
    expect(mocks.toastSuccess).toHaveBeenCalledWith("Photo updated");
    const img = screen.getByRole("img") as HTMLImageElement;
    expect(img.src).toContain("/storage/v1/object/public/athlete-photos/a1/profile.png?v=9");
  });

  it("shows the helper's message for an invalid file and a generic one otherwise", async () => {
    render(<ProfilePhotoUpload athleteId="a1" displayName="Ana" profilePhotoUrl={null} />);
    mocks.upload.mockResolvedValueOnce({ ok: false, stage: "invalid", message: "That photo is over 5 MB. Choose a smaller one." });
    pick(new File(["x"], "big.jpg", { type: "image/jpeg" }));
    await waitFor(() =>
      expect(mocks.toastError).toHaveBeenCalledWith("That photo is over 5 MB. Choose a smaller one."),
    );
    mocks.upload.mockResolvedValueOnce({ ok: false, stage: "upload", message: "row-level security" });
    pick(new File(["x"], "a.jpg", { type: "image/jpeg" }));
    await waitFor(() => expect(mocks.toastError).toHaveBeenCalledWith("Couldn't update your photo. Try again."));
  });

  it("removes the photo back to initials", async () => {
    mocks.remove.mockResolvedValue({ ok: true, profilePhotoUrl: null });
    render(<ProfilePhotoUpload athleteId="a1" displayName="Ana Silva" profilePhotoUrl="a1/profile.jpg?v=1" />);
    expect(screen.getByRole("img")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Remove" }));
    await waitFor(() => expect(mocks.toastSuccess).toHaveBeenCalledWith("Photo removed"));
    expect(mocks.remove).toHaveBeenCalledWith(expect.anything(), { athleteId: "a1", current: "a1/profile.jpg?v=1" });
    expect(screen.queryByRole("img")).toBeNull();
    expect(screen.getAllByRole("button", { name: "Add photo" })).toHaveLength(2);
  });
});
