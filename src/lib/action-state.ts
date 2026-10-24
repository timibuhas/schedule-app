export interface ActionState {
  error?: string;
  ok?: string;
}

export type FormAction = (prev: ActionState, formData: FormData) => Promise<ActionState>;
