# Shopify authorization and recovery

This guide is for the store administrator and the operator of the reviewed Aides sign-in service. The local package contains no registration, secret or production entitlement. Packaging the component grants no store access.

## Before enabling a store

1. Use a [development store](https://shopify.dev/docs/apps/build/stores/development-stores) with synthetic records and explicit permission to install a test app. Keep production and test clients, callbacks, shop domains and users separate. Review [distribution eligibility](https://shopify.dev/docs/apps/launch/distribution/select-distribution-method) before any public release.
2. For this integration use a standalone app and [Shopify managed installation](https://shopify.dev/docs/apps/build/authentication-authorization/manage-access-scopes). Declare the required read scopes `read_products` and `read_inventory`. Only after [protected-data approval](https://shopify.dev/docs/apps/launch/protected-customer-data) may the operator offer `read_orders` in `optional_scopes`. Do not declare customer, older-order, address or write access. The runtime does not require `read_locations`.
3. Follow the host’s OAuth relay runbook. Register the exact HTTPS callback ending in `/oauth/v1/{environment}/shopify/{review}/callback`. Keep the upstream client secret solely in the trusted relay. Pin the official package identity, unexpired review, approved environment and exact HTTPS shop endpoint on the host. Pin the same permanent shop hostname on the relay. Use a store label of 2–63 lowercase letters, digits or internal hyphens followed by `.myshopify.com`. The profile marker `https://shopify.invalid` is never a network target.
4. Verify a [per-user online grant](https://shopify.dev/docs/apps/build/authentication-authorization/access-tokens). The relay checks callback state, shop, timestamp, signature and app and user grants. The host binds the shop and user ID to the connection. Reauthenticate when it expires. Do not accept a manual key, an offline token or a different store as a fallback.
5. Authorize display for the selected Area and the exact permanent domain. Test a catalog-only connection first. No order or general-purpose GraphQL operation is needed to check inventory.

## Optional orders

Enable the optional grant only after separate protected-data review on both the host and relay. An authorized merchant must grant it separately in Shopify through the reviewed administrator flow. A desktop scope selection alone cannot grant upstream access. Have the user return to Aides, sign in again with product, inventory and order reads and enable the order operation separately in the intended Area.

Check each layer independently. The signed-in user and installation must both have the selected scopes. A rejected order grant must leave existing authorized catalog access in place. If a new sign-in fails, select only product and inventory reads and try again. If Shopify still grants a broader credential, first have the administrator withdraw the optional grant in Shopify. Never silently accept the extra scope.

Disable the order operation locally when it is no longer needed. To withdraw the upstream grant, use the approved merchant administration process and verify the resulting scopes. Reconnect with only the remaining permissions. Removing a local binding or allowing the session to expire does not confirm upstream withdrawal. To end all Shopify access, disconnect in Aides and have the store administrator remove the app in Shopify.

## Verification after approval

- Confirm a second user with the same label cannot reuse the first user’s connection. Check the permanent shop, Area and authorized operation on the host and on a paired client. Test a different shop, expired review and revoked access during pagination.
- In two active locations compare the same inventory item against Shopify Admin. Include equal SKUs on different variants, negative and zero counts, missing fields, an untracked item and an inaccessible location. Check the first page in the widget, then open the view and continue. Remove access and verify the results disappear.
- With separately approved synthetic orders, verify a rolling UTC period of 1 and 60 days. Compare the exact decimal current total and shop currency. Confirm missing payment stays unknown. Reject required fields that are unavailable, GraphQL errors in otherwise successful responses, cross-store results and any customer fields. Decline or withdraw order access and verify inventory separately.
- Test offline recovery and rate limits without repeated retries. Verify no records or derived values enter chat, models, indexes, logs, external notifications or persistent datasets. Keep only redacted outcomes for the deployment record. Recheck [Shopify’s API terms](https://www.shopify.com/legal/api-terms) before changes to any data use.
