-- Grants the global platform-admin role to an existing account.
-- Replace this placeholder with the account's exact email address.
-- If no user matches, INSERT ... SELECT adds no role.
-- This does not grant admin access to a specific organization.
-- Direct SQL changes bypass the application's admin audit and safeguards.
INSERT INTO user_roles (user_id, role)
SELECT user_id, 'admin'
FROM users
WHERE email = 'person@example.com'
-- Makes the statement safe to rerun if this user already has the role.
ON DUPLICATE KEY UPDATE role = 'admin';