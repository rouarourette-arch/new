import { PROVIDER_SERVICE_CATEGORIES, type ProviderProfileInput } from './providerService';

export type ProviderProfileErrors = Partial<Record<keyof ProviderProfileInput, string>>;

export function validateProviderProfile(input: ProviderProfileInput): ProviderProfileErrors {
  const errors: ProviderProfileErrors = {};
  const displayName = input.displayName.trim();
  const companyName = input.companyName?.trim() ?? '';
  const contactName = input.contactName.trim();
  const phone = input.phone.trim();
  const description = input.description?.trim() ?? '';
  if (displayName.length < 2 || displayName.length > 100) errors.displayName = 'Enter a display name between 2 and 100 characters.';
  if (companyName.length > 100) errors.companyName = 'Company name must be 100 characters or fewer.';
  if (!contactName || contactName.length > 100) errors.contactName = 'Enter a contact name of 100 characters or fewer.';
  if (!phone || phone.length > 40) errors.phone = 'Enter a phone number of 40 characters or fewer.';
  if (input.serviceCategories.length < 1 || input.serviceCategories.length > 7 || new Set(input.serviceCategories).size !== input.serviceCategories.length || input.serviceCategories.some((category) => !PROVIDER_SERVICE_CATEGORIES.includes(category))) {
    errors.serviceCategories = 'Choose one or more supported service categories.';
  }
  if (description.length > 1000) errors.description = 'Description must be 1,000 characters or fewer.';
  return errors;
}
