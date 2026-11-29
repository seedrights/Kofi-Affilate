ALTER TABLE affiliates ADD COLUMN email TEXT;

CREATE UNIQUE INDEX affiliates_email_unique ON affiliates (LOWER(email)) WHERE email IS NOT NULL;

UPDATE affiliates SET name = 'Anshu Portal', email = 'anshu@seed', active = 1 WHERE referral_code = 'S1';
UPDATE affiliates SET name = 'Badal Portal', email = 'badal@seed', active = 1 WHERE referral_code = 'S2';
UPDATE affiliates SET name = 'Alom Portal', email = 'alom@seed', active = 1 WHERE referral_code = 'S3';
UPDATE affiliates SET name = 'Ayush Portal', email = 'ayush@seed', active = 1 WHERE referral_code = 'S4';
