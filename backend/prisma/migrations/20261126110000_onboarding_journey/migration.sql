CREATE TYPE "OnboardingJourney" AS ENUM ('OWNER', 'LIVING_MEMBER', 'BUILDINGS_MEMBER', 'PROVIDER');

ALTER TABLE "users"
ADD COLUMN "onboardingJourney" "OnboardingJourney";
