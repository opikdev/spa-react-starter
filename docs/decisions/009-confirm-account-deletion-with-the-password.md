# 009. Confirm account deletion with the password

- **Status**: accepted
- **Context**: Privacy laws such as the GDPR give people the right to have their data deleted. A stolen or unlocked session must not be enough to destroy an account.
- **Decision**: The settings page asks for the password and sends it to `DELETE /v1/users/me`. The API checks it, deletes the account at once, and ends every session. A wrong password is a 403 `wrong-password`, not a 401, because the app treats a 401 as a session that ended.
- **Consequences**:
  - Every API behind the app must offer this endpoint, or the project removes `DeleteAccount` from the settings page.
  - HTTP gives a `DELETE` body no general meaning, so a proxy may drop it. The request then fails, and deletes nothing.
  - Accounts without a password, such as ones from social login, need another way to confirm.
