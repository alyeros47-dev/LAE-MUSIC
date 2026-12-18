-- Clean pre-activation rollback only. Never delete invitations, membership or financial history.
BEGIN;
DO $$ BEGIN
 IF EXISTS(SELECT 1 FROM ambassador_members) OR EXISTS(SELECT 1 FROM ambassador_invitations)
 OR EXISTS(SELECT 1 FROM ambassador_reward_entries) OR EXISTS(SELECT 1 FROM ambassador_risk_reviews)
 OR (SELECT COUNT(*) FROM ambassador_program_settings)>1
 THEN RAISE EXCEPTION 'Ambassador activity exists: preserve history and use a forward repair'; END IF;
END $$;
DROP TRIGGER payment_product_reversals_ambassador_adjustment ON payment_product_reversals;
DROP TRIGGER prepaid_risk_events_ambassador_adjustment ON prepaid_risk_events;
DROP TRIGGER payment_refund_cases_ambassador_adjustment ON payment_refund_cases;
DROP TRIGGER refund_complaints_ambassador_adjustment ON refund_complaints;
DROP TRIGGER refund_complaint_reviews_ambassador_adjustment ON refund_complaint_reviews;
DROP TABLE ambassador_progress_totals,ambassador_customer_totals,ambassador_reward_releases,ambassador_milestones,ambassador_reward_entries,ambassador_allocations,ambassador_risk_reviews,ambassador_members,ambassador_invitation_revocations,ambassador_invitations,ambassador_slots,ambassador_program_settings;
DROP FUNCTION lae_ambassador_progress_update(),lae_ambassador_policy_guard(),lae_ambassador_refund_adjustment(),lae_ambassador_release_guard(),lae_ambassador_milestone_guard(),lae_ambassador_entry_guard(),lae_ambassador_allocation_guard(),lae_ambassador_member_guard(),lae_ambassador_totals(BIGINT,TEXT),lae_ambassador_purchase(UUID);
DELETE FROM platform_migrations WHERE version='049-founding-ambassadors.sql';
COMMIT;
