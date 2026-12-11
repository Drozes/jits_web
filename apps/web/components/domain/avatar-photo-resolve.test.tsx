import { describe, it, expect, vi } from "vitest";
import { render } from "@testing-library/react";
import { NotificationToast } from "./notification-toast";
import { ParticipantCard } from "@/app/(app)/session/[id]/lobby/participant-card";

// Radix AvatarImage only mounts its <img> after a real load; a plain <img> stands in.
vi.mock("@/components/ui/avatar", () => ({
  Avatar: ({ children }: { children: React.ReactNode }) => <div>{children}</div>,
  // eslint-disable-next-line @next/next/no-img-element -- test stand-in for the Radix image
  AvatarImage: ({ src, alt }: { src?: string; alt?: string }) => (src ? <img src={src} alt={alt ?? ""} /> : null),
  AvatarFallback: ({ children }: { children: React.ReactNode }) => <span>{children}</span>,
}));
vi.mock("next/navigation", () => ({ useRouter: () => ({ push: vi.fn() }) }));
vi.mock("sonner", () => ({ toast: { dismiss: vi.fn() } }));

const KEY_URL = "/storage/v1/object/public/athlete-photos/a1/profile.jpg?v=2";

describe("photo values are resolved before rendering", () => {
  it("NotificationToast resolves a storage key and leaves no img without a photo", () => {
    const { container, rerender } = render(
      <NotificationToast id={1} payload={{ title: "Ana", body: "hi", avatarUrl: "a1/profile.jpg?v=2" } as never} />,
    );
    expect(container.querySelector("img")?.getAttribute("src")).toContain(KEY_URL);
    rerender(<NotificationToast id={1} payload={{ title: "Ana", body: "hi", avatarUrl: null } as never} />);
    expect(container.querySelector("img")).toBeNull();
  });

  it("ParticipantCard resolves a storage key and passes SSO URLs through", () => {
    const base = { athleteId: "a1", displayName: "Ana", currentElo: 1000, currentWeight: null, status: "available" };
    const { container, rerender } = render(
      <ParticipantCard participant={{ ...base, profilePhotoUrl: "a1/profile.jpg?v=2" } as never} onChallenge={vi.fn()} isBusy={false} />,
    );
    expect(container.querySelector("img")?.getAttribute("src")).toContain(KEY_URL);
    rerender(
      <ParticipantCard
        participant={{ ...base, profilePhotoUrl: "https://lh3.googleusercontent.com/a/x=s96-c" } as never}
        onChallenge={vi.fn()}
        isBusy={false}
      />,
    );
    expect(container.querySelector("img")?.getAttribute("src")).toBe("https://lh3.googleusercontent.com/a/x=s256-c");
  });
});
