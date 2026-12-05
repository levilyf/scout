# Scout email-link verification setup

Scout uses Supabase's built-in confirmation email. Custom SMTP is not required for the built-in template, and email confirmation remains enabled.

## Supabase dashboard

1. Open Authentication → URL Configuration.
2. Add this Redirect URL pattern:
   `scout://**`
3. Save the configuration.
4. Keep the Confirm signup email template on its default confirmation-link content. Do not replace it with an OTP token template.
5. Keep custom SMTP disabled if using Supabase's built-in email service.

The app passes `Linking.createURL('auth/callback')` as `emailRedirectTo`. The configured Expo scheme is `scout`, so the callback is `scout://auth/callback`. The Supabase allow-list pattern `scout://**` permits this callback.

## Signup flow

1. User signs up with email and password.
2. Supabase sends its normal confirmation-link email.
3. User opens the email on the same device and taps Confirm your email address.
4. Supabase redirects to `scout://auth/callback`.
5. Scout exchanges the callback code or restores the access/refresh tokens, verifies that the email is confirmed, and persists the Supabase session in SecureStore.
6. Scout opens the authenticated onboarding flow.

## Delivery limitation

Supabase's built-in SMTP is restricted to addresses belonging to the project's organization team and has strict shared rate limits. If a recipient is not authorized, Supabase may reject delivery with `email_address_not_authorized`. For arbitrary users, configure a verified sender domain and custom SMTP later. Do not disable email confirmation to bypass delivery restrictions.

## Test checklist

- Confirm custom SMTP is disabled.
- Confirm `scout://auth/callback` is in Supabase Redirect URLs.
- Rebuild/restart the app after pulling the branch.
- Sign up with an authorized test email.
- Open the newest confirmation email on the same Android device.
- Confirm Android opens Scout and the app proceeds to onboarding.
- Force-close and reopen Scout; confirm the authenticated session survives.
