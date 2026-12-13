import { render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { FilesPage } from "./FilesPage";

vi.mock("./fs/recentFolders", () => ({
  loadRecentFolders: async () => [],
  rememberFolder: vi.fn(),
  forgetFolder: vi.fn(),
}));

afterEach(() => {
  delete (window as { showDirectoryPicker?: unknown }).showDirectoryPicker;
});

describe("FilesPage", () => {
  it("tells Safari and iPhone users which browsers can open folders", () => {
    render(<FilesPage />);
    expect(screen.getByRole("heading", { name: "이 브라우저에서는 폴더를 열 수 없어요" })).toBeTruthy();
    expect(screen.queryByRole("button", { name: "폴더 열기" })).toBeNull();
  });

  it("offers to open a folder where the browser supports it", () => {
    (window as { showDirectoryPicker?: unknown }).showDirectoryPicker = vi.fn();
    render(<FilesPage />);
    expect(screen.getByRole("button", { name: "폴더 열기" })).toBeTruthy();
  });
});
