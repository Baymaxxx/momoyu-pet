export interface PurrsorPet {
  id: string;
  name: string;
  word: string;
  moves: string;
  look: {
    fur: [number, number, number];
    marks: [number, number, number];
    folds: [number, number, number];
    border: [number, number, number];
    outline: number;
    pattern: string;
    mouth: number;
    eyes: {
      ring: [number, number, number];
      inside: [number, number, number] | null;
      lines: [number, number, number];
      radius: number;
      at: [number, number];
    };
    patches: Array<{
      part: number;
      at: [number, number, number];
      size: [number, number, number];
      color: [number, number, number];
      mirrored?: boolean;
    }>;
  };
  build: Record<string, unknown>;
}

export interface PurrsorClip {
  duration: number;
  loops: boolean;
}

export interface PurrsorData {
  channels: string[];
  clips: Record<string, PurrsorClip>;
  pets: PurrsorPet[];
  berth: Record<string, unknown>;
  letters: Record<string, [number, number[][][]]>;
  moves: Record<string, Record<string, unknown>>;
  slots: Record<string, number>;
  ranges: Record<string, unknown>;
  shader: string;
}

export declare const data: PurrsorData;
