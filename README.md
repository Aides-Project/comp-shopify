# Shopify for Aides

[简体中文](README.zh-Hans.md)

## Overview

Check which product variants have fewer units available than you need at each store location. Compare those counts with stock on hand. With separate order access, review payment and fulfillment status for recent orders. All store operations are read-only.

## Features

- Browse products and variants or start with inventory items. Follow the numeric IDs to compare the same item at different locations. Multiple variants may share a SKU.
- Compare **available** units with **on hand** units. The low-stock check uses available units only. Negative and zero quantities count. Untracked items and missing available quantities are excluded. If the on-hand value is missing, a known available quantity still counts.
- Use the widget to check the first page at one active location. The workspace keeps your location and threshold in its local settings. Select the heading to continue in the matching view. Review the filters and run the check there.
- For approved stores, inspect the last 1–60 days of orders, newest first. Check each order ID, number, current total in shop currency, payment and fulfillment. Missing payment status stays unknown. The current order total does not tell you how much was collected or settled.

Each request covers up to 25 source rows per page, through page 10. Low-stock filtering happens within each page of variants. Continue when another page is available even if the current one has no matches. Check the time, page, partial status and missing counts before drawing conclusions. The data can change between reads. For a larger catalog, check the remaining variants in Shopify.

## Getting started

1. In the Area where you want to work, enable Shopify. In account settings, check the approved shop and sign in as a user who can read its products and inventory. Choose those two permissions for low stock. Leave orders off unless access has been approved separately.
2. Select the connection in the Area, allow display and enable only the reads you need. Bind the exact permanent domain shown for the store, such as `sample-shop.myshopify.com`, in lowercase without a protocol or path. Check the account and shop again if labels match.
3. Open the Shopify view. Choose **Products**, select a product and click **Show variants**. Select a variant and click **Show stock by location**. You can also start with **Inventory items**. To find low stock, choose **Locations**, select an active location, enter a whole-number threshold and click **Check low stock here**. If **Next** is available, continue even after an empty page.
4. On the dashboard, open **Edit widgets** and select **Shopify low stock**. The preview uses fictional variants and never contacts the shop. Choose small (1×1), medium (2×1, default) or large (2×2). Choose the shop and enter the numeric location ID and threshold (default 5). Click **Check first page** to see up to one, three or six matches respectively. **Hide** clears results. The widget has no order access.
5. After separate approval, enable the orders permission on the connection and the recent orders operation in the Area. Expand **Recent orders**, select a period and click **Read orders**. The window starts at the displayed UTC start time and ends just before the displayed end time. To open a supported original, check the store and destination before confirming.

If an operation is unavailable, check the current account, scope and Area settings. Sign in again after the online session expires. If offline, reconnect first. If throttled, wait for the indicated interval. If a page changes underneath you or a required field is unavailable, recheck access and restart from the first page. The component does not substitute sample data.

## Examples

Ask “How do I list variants with fewer than five units available at each warehouse?” The Skill explains how to run the check in the view without reading the shop. Select each warehouse in turn. At a threshold of 5, a variant with 4 available and 8 on hand appears. One with exactly 5 available stays out. An unknown count remains a gap. Inspect the other pages and repeat for the next location.

## Requirements

Use Aides 0.8.6 or later with the Shopify panel and widget, presentation version 4, service v1, ecosystemServices v2, serviceGroups v1 and widgetPresentation v1 on the client and workspace host. Upgrade both endpoints if the controls are missing. The guide works without a store. Store reads require internet access, an authorized Shopify store user, a trusted package, a current reviewed sign-in service and an approved shop registration. With no registration, login stays unavailable.

Testing requires an approved [development store](https://shopify.dev/docs/apps/build/stores/development-stores). Shopify’s plan and service limits apply. This component initiates no purchase or plan change. [Distribution eligibility](https://shopify.dev/docs/apps/launch/distribution/select-distribution-method) and [protected customer data access](https://shopify.dev/docs/apps/launch/protected-customer-data) require separate checks.

## Permissions

- The workspace host uses [online user access](https://shopify.dev/docs/apps/build/authentication-authorization/access-tokens) through a reviewed authorization service. Never paste credentials into a page or chat. The host sends fixed GraphQL reads to the approved shop. The component cannot provide a URL, query or token.
- `read_products` covers products and variants. `read_inventory` covers items, minimal [location information](https://shopify.dev/docs/api/admin-graphql/2026-10/objects/Location) and [quantities](https://shopify.dev/docs/api/admin-graphql/2026-10/objects/InventoryLevel). Low stock needs both. No location address is requested.
- [Orders](https://shopify.dev/docs/api/admin-graphql/2026-10/objects/Order) require separate protected-data approval, merchant consent to the [optional scope](https://shopify.dev/docs/apps/build/authentication-authorization/manage-access-scopes) `read_orders` and the signed-in user’s permission. Older orders, names, addresses and contact details are outside this query. Declining orders leaves authorized catalog and inventory reads available.
- Store records and derived values stay in the authorized native display. No model access, training, history, search index, embeddings, automated refresh, export or write operations are provided. The Skill offers instructions only. Keep business data out of chat.
- To stop local order reads, disable the operation in the Area. Ask the store administrator to withdraw the optional grant in Shopify to remove upstream access. Reconnect with the remaining permissions and verify the selected shop. To stop all reads, disable the connection and remove its bindings. For complete upstream removal, the store administrator can uninstall the Shopify app. Removing the Aides component leaves Shopify records intact. After reinstalling, review the account and permissions again.

## Development

Use Node.js 24.12 or later. The [pinned tools checkout](https://github.com/Aides-Project/components/tree/62a415fbe88026cf3556d43ffaf778fe7aac7020) predates this unreleased format. To test the development branch, use the CLI and SDK from one reviewed checkout supporting both `connectors/` and `widgetPresentation` v1. Set AIDES_COMPONENT_CLI to the absolute path of cli/index.mts in that checkout. Before installation, check that `inspect` lists service v1, ecosystemServices v2, serviceGroups v1 and widgetPresentation v1 under hostRequirements.

~~~sh
node "$AIDES_COMPONENT_CLI" inspect
node "$AIDES_COMPONENT_CLI" validate
node "$AIDES_COMPONENT_CLI" locales
node "$AIDES_COMPONENT_CLI" test component test/fixtures/contracts.json
node --test test/*.test.mjs
node "$AIDES_COMPONENT_CLI" publication check
node "$AIDES_COMPONENT_CLI" publication check --version 1.0.0
node "$AIDES_COMPONENT_CLI" package component dist
node "$AIDES_COMPONENT_CLI" verify dist/shopify-1.0.0.zip dist/shopify-1.0.0.zip.sha256
~~~

Set AIDES_DEBUG_SERVER to the corresponding absolute debug AidesServer path. Run the offline installation check with a disposable workspace.

~~~sh
node "$AIDES_COMPONENT_CLI" inspect dist/shopify-1.0.0.zip
node test/isolated.mjs dist/shopify-1.0.0.zip
~~~

Review [service onboarding and recovery](AUTHORIZATION.md) before testing a real registration. Preview both languages in normal, empty, error and denied states. Exercise the fixed Admin GraphQL 2026-10 queries against synthetic responses before requesting any store access. Only the contents of component/ belong in the ZIP.

## Contributing

Follow the [contribution guide](CONTRIBUTING.md). Use synthetic stores and records only. Include denial cases, both languages and [release notes](CHANGELOG.md) with each change.

## License

[MIT](LICENSE) covers the component. Shopify service access remains subject to the [Shopify API terms](https://www.shopify.com/legal/api-terms).
