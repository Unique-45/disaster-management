export interface VerificationEmailMessage {
  readonly to: string;
  readonly token: string;
  readonly expiresAt: Date;
  readonly correlationId: string;
}

export interface VerificationEmailTransport {
  /**
   * Resolve on provider acceptance. Reject on failure or uncertain acceptance.
   * Keep the recipient, token and any generated verification URL out of logs.
   */
  sendPasswordResetEmail?(message: VerificationEmailMessage): Promise<void>;
  sendVerificationEmail(message: VerificationEmailMessage): Promise<void>;
}
