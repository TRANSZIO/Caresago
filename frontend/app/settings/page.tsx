/**
 * @file page.tsx
 * @route /settings
 * @description Settings Alias Page matching CPIP pattern.
 *
 * @developer_reference
 * - Serves as an alias/redirect entry point mapping `/settings` directly to the `ProfilePage` component.
 * - Centralizes operator profile configuration, active sessions, and payment gateway security under `/settings`.
 */

'use client';

import ProfilePage from '../profile/page';

export default ProfilePage;
