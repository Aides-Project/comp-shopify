# Changelog

## Unreleased

### Changed

- Preview low stock in three widget sizes using fictional variants without contacting the shop. The initial size is medium.
- Update the client and workspace host to Aides 0.8.6 or later. Store permissions are unchanged.

## 1.0.0

### Added

- Browse products and variants, compare inventory by location and check low stock against a threshold in the view or widget.
- Check recent orders in the shop currency, including payment and fulfillment status, after separate approval.
- Follow step-by-step guidance in English or Simplified Chinese without giving the Skill access to business data.

### Security

- Connect one approved store with read-only product and inventory permissions. Leave orders off until the store grants access.
- Remove order access independently. The widget reads only low stock. Store data stays out of models and automation.
