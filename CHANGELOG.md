# Changelog

## Unreleased

## 1.0.0

### Added

- Browse products and variants, compare inventory by location and check low stock against a threshold in the view or widget.
- Check recent orders in the shop currency, including payment and fulfillment status, after separate approval.
- Follow step-by-step guidance in English or Simplified Chinese without giving the Skill access to business data.

### Security

- Connect one approved store with read-only product and inventory permissions. Leave orders off until the store grants access.
- Remove order access independently. The widget reads only low stock. Store data stays out of models and automation.
