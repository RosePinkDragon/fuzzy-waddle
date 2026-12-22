/**
 * The hook that ported art gives the app to move one of its parts (a mockup's `data-move`, #189). On its
 * own a part is drawn exactly as the mockup has it; a scene passes its own `Move` to animate it.
 */
import type { ComponentType, ReactNode } from 'react';

export type SceneMove = ComponentType<{ name: string; children: ReactNode }>;

export interface MoveProps {
  Move?: SceneMove;
}

export const Still: SceneMove = ({ children }) => <>{children}</>;
