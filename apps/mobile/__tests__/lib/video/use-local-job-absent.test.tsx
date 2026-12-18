/**
 * "This phone doesn't have the film" is only claimed once this phone's jobs
 * are read and none is the viewer's for the match (jits-8pyo).
 */
const mockLoad = jest.fn();
jest.mock("@/lib/video/upload-persistence", () => ({
  probeUploadJob: (m: string) => mockLoad(m),
}));

import { renderHook, waitFor } from "@testing-library/react-native";
import { useLocalJobAbsent } from "@/lib/video/use-local-job-absent";

const M = "aaaaaaaa-1111-4111-8111-111111111111";
const entry = { matchId: M, status: "paused" } as never;

beforeEach(() => mockLoad.mockReset());

describe("useLocalJobAbsent", () => {
  it("is true once the read finds no job", async () => {
    mockLoad.mockResolvedValue({ state: "missing" });
    const { result } = renderHook(() => useLocalJobAbsent(M, "A1", null));
    expect(result.current).toBe(false);
    await waitFor(() => expect(result.current).toBe(true));
  });

  it("is true when the job on this phone is another athlete's", async () => {
    mockLoad.mockResolvedValue({ state: "found", job: { matchId: M, uploaderAthleteId: "B9" } });
    const { result } = renderHook(() => useLocalJobAbsent(M, "A1", null));
    await waitFor(() => expect(result.current).toBe(true));
  });

  it("stays false when this phone holds the viewer's job", async () => {
    mockLoad.mockResolvedValue({ state: "found", job: { matchId: M, uploaderAthleteId: "A1" } });
    const { result } = renderHook(() => useLocalJobAbsent(M, "A1", null));
    await waitFor(() => expect(mockLoad).toHaveBeenCalled());
    await new Promise((r) => setTimeout(r, 0));
    expect(result.current).toBe(false);
  });

  it("stays false when storage cannot be read (unknown, not absent)", async () => {
    mockLoad.mockResolvedValue({ state: "unknown" });
    const { result } = renderHook(() => useLocalJobAbsent(M, "A1", null));
    await waitFor(() => expect(mockLoad).toHaveBeenCalled());
    await new Promise((r) => setTimeout(r, 0));
    expect(result.current).toBe(false);
  });

  it("stays false when the read throws", async () => {
    mockLoad.mockRejectedValue(new Error("storage"));
    const { result } = renderHook(() => useLocalJobAbsent(M, "A1", null));
    await waitFor(() => expect(mockLoad).toHaveBeenCalled());
    await new Promise((r) => setTimeout(r, 0));
    expect(result.current).toBe(false);
  });

  it("is false while an upload entry exists, without reading", () => {
    const { result } = renderHook(() => useLocalJobAbsent(M, "A1", entry));
    expect(result.current).toBe(false);
    expect(mockLoad).not.toHaveBeenCalled();
  });

  it("is false without a viewer or match", () => {
    expect(renderHook(() => useLocalJobAbsent(M, null, null)).result.current).toBe(false);
    expect(renderHook(() => useLocalJobAbsent(null, "A1", null)).result.current).toBe(false);
    expect(mockLoad).not.toHaveBeenCalled();
  });
});
