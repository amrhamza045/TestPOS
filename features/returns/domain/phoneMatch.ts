/**
 * Sale lookup by phone uses the canonical C3 phone-matching rule, which
 * lives with the other phone identity helpers in the customers domain.
 */
export { phonesMatch } from '../../customers/domain/purchaseInsights';
