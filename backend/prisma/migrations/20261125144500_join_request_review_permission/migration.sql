INSERT INTO "permissions" ("id", "code", "description")
VALUES (gen_random_uuid(), 'members:review_join_requests', 'Review workspace join requests')
ON CONFLICT ("code") DO NOTHING;