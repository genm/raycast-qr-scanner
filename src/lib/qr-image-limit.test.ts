import jsQR from "jsqr";
import { PNG } from "pngjs";
import { expect, it, vi } from "vitest";

import { decodeQRImage } from "./qr-image";

vi.mock("jsqr", () => ({ default: vi.fn<typeof jsQR>() }));

it("caps decoder calls even when the same code keeps being detected", async () => {
  const corner = { x: 0, y: 0 };
  vi.mocked(jsQR).mockReturnValue({
    data: "repeat",
    binaryData: [],
    chunks: [],
    version: 1,
    location: {
      topLeftCorner: corner,
      topRightCorner: corner,
      bottomLeftCorner: corner,
      bottomRightCorner: corner,
      topLeftFinderPattern: corner,
      topRightFinderPattern: corner,
      bottomLeftFinderPattern: corner,
      bottomRightAlignmentPattern: corner,
    },
  });

  const image = new PNG({ width: 1, height: 1, fill: true });
  await expect(decodeQRImage(PNG.sync.write(image))).resolves.toEqual(["repeat"]);
  expect(jsQR).toHaveBeenCalledTimes(64);
});
