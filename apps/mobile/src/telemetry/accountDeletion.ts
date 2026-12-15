export const DELETE_CONFIRMATION_KEYWORD = 'DELETE' as const;

export function canConfirmAccountDeletion(confirmationInput: string): boolean {
  return confirmationInput.trim() === DELETE_CONFIRMATION_KEYWORD;
}
