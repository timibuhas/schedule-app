import type { Position } from "@prisma/client";

export const POSITIONS: Position[] = ["DIRECTOR", "CAMERA_1", "CAMERA_2", "CAMERA_3"];

export const POSITION_LABELS: Record<Position, string> = {
  DIRECTOR: "Live",
  CAMERA_1: "Camera față",
  CAMERA_2: "Camera mijloc",
  CAMERA_3: "Camera spate",
};
