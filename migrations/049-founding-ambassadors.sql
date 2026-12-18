-- Additive: prospective, isolated programme. No historic user, credit or commission is rewritten.
CREATE TABLE ambassador_program_settings (
 id BIGSERIAL PRIMARY KEY, enabled BOOLEAN NOT NULL DEFAULT FALSE,
 starts_at TIMESTAMPTZ NOT NULL, ends_at TIMESTAMPTZ NOT NULL,
 terms_reviewed BOOLEAN NOT NULL DEFAULT FALSE, terms_version TEXT NOT NULL,
 counting_mode TEXT NOT NULL DEFAULT 'purchases' CHECK(counting_mode IN('purchases','unique_customers')),
 milestone_targets INTEGER[] NOT NULL DEFAULT ARRAY[1000,10000,100000] CHECK(cardinality(milestone_targets)=3 AND milestone_targets[1]>0 AND milestone_targets[2]>milestone_targets[1] AND milestone_targets[3]>milestone_targets[2]),
 counting_rules_reviewed BOOLEAN NOT NULL DEFAULT FALSE, payout_rules_reviewed BOOLEAN NOT NULL DEFAULT FALSE,
 actor TEXT NOT NULL, reason TEXT NOT NULL, created_at TIMESTAMPTZ NOT NULL DEFAULT clock_timestamp(),
 CHECK(starts_at<ends_at), CHECK(NOT enabled OR (terms_reviewed AND counting_rules_reviewed))
);
INSERT INTO ambassador_program_settings(starts_at,ends_at,terms_version,actor,reason)
 VALUES('2027-01-01T00:00:00Z','2028-01-01T00:00:00Z','founding-ambassador-first-repeat-v2','migration','Draft programme; management and compliance approval required');
CREATE TABLE ambassador_slots(number SMALLINT PRIMARY KEY CHECK(number BETWEEN 1 AND 100));
INSERT INTO ambassador_slots SELECT generate_series(1,100);
CREATE TABLE ambassador_invitations (
 id UUID PRIMARY KEY, code_hash TEXT NOT NULL UNIQUE CHECK(length(code_hash)=64),
 email_hash TEXT NOT NULL CHECK(length(email_hash)=64), expires_at TIMESTAMPTZ NOT NULL,
 created_by TEXT NOT NULL, created_at TIMESTAMPTZ NOT NULL DEFAULT clock_timestamp()
);
CREATE TABLE ambassador_invitation_revocations (
 invitation_id UUID PRIMARY KEY REFERENCES ambassador_invitations(id), actor TEXT NOT NULL, reason TEXT NOT NULL,
 created_at TIMESTAMPTZ NOT NULL DEFAULT clock_timestamp()
);
CREATE TABLE ambassador_members (
 number SMALLINT PRIMARY KEY REFERENCES ambassador_slots(number) CHECK(number BETWEEN 1 AND 100),
 artist_id BIGINT NOT NULL UNIQUE REFERENCES creators(id), invitation_id UUID NOT NULL UNIQUE REFERENCES ambassador_invitations(id),
 settings_id BIGINT NOT NULL REFERENCES ambassador_program_settings(id), terms_version TEXT NOT NULL,
 joined_at TIMESTAMPTZ NOT NULL DEFAULT clock_timestamp()
);
CREATE TABLE ambassador_risk_reviews (
 id BIGSERIAL PRIMARY KEY, artist_id BIGINT NOT NULL REFERENCES creators(id),
 decision TEXT NOT NULL CHECK(decision IN('hold','exclude','clear')), evidence_hash TEXT NOT NULL,
 actor TEXT NOT NULL, created_at TIMESTAMPTZ NOT NULL DEFAULT clock_timestamp()
);
CREATE INDEX ambassador_risk_artist ON ambassador_risk_reviews(artist_id,id DESC);
CREATE TABLE ambassador_allocations (
 order_id UUID PRIMARY KEY REFERENCES prepaid_lots(order_id), ambassador_id BIGINT NOT NULL REFERENCES ambassador_members(artist_id),
 direct_id BIGINT NOT NULL REFERENCES creators(id), creator_id BIGINT NOT NULL REFERENCES creators(id),
 settings_id BIGINT NOT NULL REFERENCES ambassador_program_settings(id), mode TEXT NOT NULL CHECK(mode IN('live','test')),
 purchase_usd_minor BIGINT NOT NULL CHECK(purchase_usd_minor>0), reward_usd_minor BIGINT NOT NULL CHECK(reward_usd_minor=(purchase_usd_minor*10+50)/100),
 verified_at TIMESTAMPTZ NOT NULL, created_at TIMESTAMPTZ NOT NULL DEFAULT clock_timestamp(),
 CHECK(ambassador_id<>creator_id AND ambassador_id<>direct_id AND creator_id<>direct_id)
);
CREATE INDEX ambassador_allocation_network ON ambassador_allocations(ambassador_id,mode,creator_id);
CREATE TABLE ambassador_reward_entries (
 id BIGSERIAL PRIMARY KEY, order_id UUID NOT NULL REFERENCES ambassador_allocations(order_id),
 event_key TEXT NOT NULL, amount_usd_minor BIGINT NOT NULL CHECK(amount_usd_minor<>0),
 reason TEXT NOT NULL CHECK(reason IN('purchase','adjustment')), created_at TIMESTAMPTZ NOT NULL DEFAULT clock_timestamp(),
 UNIQUE(order_id,event_key)
);
-- Derived counters keep payment-time work bounded as networks approach 100,000 purchases.
-- The immutable per-purchase reward entries remain the source of truth.
CREATE TABLE ambassador_customer_totals (
 ambassador_id BIGINT NOT NULL REFERENCES ambassador_members(artist_id),mode TEXT NOT NULL CHECK(mode IN('live','test')),creator_id BIGINT NOT NULL REFERENCES creators(id),
 qualifying_purchases BIGINT NOT NULL CHECK(qualifying_purchases>=0),sales_usd_minor BIGINT NOT NULL CHECK(sales_usd_minor>=0),reward_usd_minor BIGINT NOT NULL CHECK(reward_usd_minor>=0),
 PRIMARY KEY(ambassador_id,mode,creator_id)
);
CREATE TABLE ambassador_progress_totals (
 ambassador_id BIGINT NOT NULL REFERENCES ambassador_members(artist_id),mode TEXT NOT NULL CHECK(mode IN('live','test')),
 qualifying_purchases BIGINT NOT NULL CHECK(qualifying_purchases>=0),qualifying_customers BIGINT NOT NULL CHECK(qualifying_customers>=0),
 sales_usd_minor BIGINT NOT NULL CHECK(sales_usd_minor>=0),reward_usd_minor BIGINT NOT NULL CHECK(reward_usd_minor>=0),PRIMARY KEY(ambassador_id,mode)
);
CREATE TABLE ambassador_milestones (
 ambassador_id BIGINT NOT NULL REFERENCES ambassador_members(artist_id), mode TEXT NOT NULL CHECK(mode IN('live','test')),
 stage SMALLINT NOT NULL CHECK(stage BETWEEN 1 AND 3), qualifying_creators INTEGER NOT NULL,
 settings_id BIGINT NOT NULL REFERENCES ambassador_program_settings(id), target_count INTEGER NOT NULL CHECK(target_count>0),
 cumulative_reward_usd_minor BIGINT NOT NULL CHECK(cumulative_reward_usd_minor>=0),
 achieved_at TIMESTAMPTZ NOT NULL DEFAULT clock_timestamp(), PRIMARY KEY(ambassador_id,mode,stage),
 CHECK(qualifying_creators>=target_count)
);
CREATE TABLE ambassador_reward_releases (
 id UUID PRIMARY KEY, ambassador_id BIGINT NOT NULL REFERENCES ambassador_members(artist_id), mode TEXT NOT NULL CHECK(mode IN('live','test')),
 stage SMALLINT NOT NULL, amount_usd_minor BIGINT NOT NULL CHECK(amount_usd_minor>0),
 settlement_evidence_hash TEXT NOT NULL, actor TEXT NOT NULL, request_key TEXT NOT NULL UNIQUE,
 created_at TIMESTAMPTZ NOT NULL DEFAULT clock_timestamp(),
 FOREIGN KEY(ambassador_id,mode,stage) REFERENCES ambassador_milestones(ambassador_id,mode,stage)
);
-- The permanent, two-edge relationship is the only network evidence. Never recurse to a third level.
CREATE FUNCTION lae_ambassador_purchase(purchase UUID)
 RETURNS TABLE(ambassador_id BIGINT,direct_id BIGINT,creator_id BIGINT,mode TEXT,purchase_usd_minor BIGINT,verified_at TIMESTAMPTZ)
 LANGUAGE sql STABLE AS $$
 SELECT m.artist_id,t.referrer_id,o.artist_id,p.mode,o.amount_minor,r.verified_at
 FROM commerce_orders o JOIN prepaid_order_terms t ON t.order_id=o.id
 JOIN prepaid_lots l ON l.order_id=o.id JOIN commerce_receipts r ON r.order_id=o.id
 JOIN payment_presentments p ON p.order_id=o.id AND p.provider=r.provider AND p.payment_id=r.payment_id AND p.merchant_id=r.merchant_id AND p.base_minor=r.amount_minor
 JOIN prepaid_referrals b ON b.artist_id=t.referrer_id
 JOIN ambassador_members m ON m.artist_id=b.referrer_id
 JOIN creators buyer ON buyer.id=o.artist_id JOIN creators direct ON direct.id=t.referrer_id JOIN creators leader ON leader.id=m.artist_id
 WHERE o.id=purchase AND o.kind='prepaid_generation_credits' AND o.status='paid' AND o.currency='USD'
 AND EXISTS(SELECT 1 FROM prepaid_referrals original WHERE original.artist_id=o.artist_id AND original.referrer_id=t.referrer_id)
 AND t.quantity>=2 AND t.affiliate_active
 AND (EXISTS(SELECT 1 FROM prepaid_affiliates f WHERE f.artist_id=t.referrer_id) OR EXISTS(SELECT 1 FROM ambassador_members f WHERE f.artist_id=t.referrer_id))
 AND r.amount_minor=o.amount_minor AND m.joined_at<=r.verified_at
 AND o.artist_id<>m.artist_id AND o.artist_id<>t.referrer_id AND t.referrer_id<>m.artist_id
 AND lower(btrim(buyer.email))<>lower(btrim(leader.email)) AND lower(btrim(buyer.email))<>lower(btrim(direct.email))
 AND NOT EXISTS(SELECT 1 FROM payment_product_reversals v WHERE v.order_id=o.id)
 AND NOT EXISTS(SELECT 1 FROM refund_complaints c LEFT JOIN refund_complaint_reviews v ON v.complaint_id=c.id WHERE c.artist_order_id=o.id AND COALESCE(v.status,'under_review')<>'resolved_no_refund')
 AND NOT EXISTS(SELECT 1 FROM payment_refund_cases h WHERE h.order_id=o.id AND h.status NOT IN('declined','refunded'))
 AND NOT EXISTS(SELECT 1 FROM prepaid_risk_events e WHERE e.order_id=o.id AND e.kind IN('hold','fraud','refund','chargeback') AND e.created_at>COALESCE((SELECT MAX(c.created_at) FROM prepaid_risk_events c WHERE c.order_id=o.id AND c.kind='cleared'),'-infinity'::timestamptz))
 AND NOT EXISTS(SELECT 1 FROM (SELECT DISTINCT ON(artist_id) decision FROM ambassador_risk_reviews WHERE artist_id IN(o.artist_id,t.referrer_id,m.artist_id) ORDER BY artist_id,id DESC) risk WHERE decision<>'clear')
 $$;
CREATE FUNCTION lae_ambassador_totals(member BIGINT,book TEXT)
 RETURNS TABLE(qualifying BIGINT,reward BIGINT,sales BIGINT) LANGUAGE sql STABLE AS $$
 SELECT COALESCE((SELECT CASE WHEN (SELECT counting_mode FROM ambassador_program_settings ORDER BY id DESC LIMIT 1)='purchases' THEN qualifying_purchases ELSE qualifying_customers END FROM ambassador_progress_totals WHERE ambassador_id=member AND mode=book),0),
 COALESCE((SELECT reward_usd_minor FROM ambassador_progress_totals WHERE ambassador_id=member AND mode=book),0),
 COALESCE((SELECT sales_usd_minor FROM ambassador_progress_totals WHERE ambassador_id=member AND mode=book),0)
 $$;
CREATE FUNCTION lae_ambassador_progress_update() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE a ambassador_allocations;current_reward BIGINT;prior_reward BIGINT;delta_count BIGINT;delta_unique BIGINT;people ambassador_customer_totals;
BEGIN
 SELECT * INTO a FROM ambassador_allocations WHERE order_id=NEW.order_id;
 SELECT COALESCE(SUM(amount_usd_minor),0) INTO current_reward FROM ambassador_reward_entries WHERE order_id=NEW.order_id;
 prior_reward:=current_reward-NEW.amount_usd_minor;
 delta_count:=(current_reward>0)::int-(prior_reward>0)::int;
 INSERT INTO ambassador_customer_totals(ambassador_id,mode,creator_id,qualifying_purchases,sales_usd_minor,reward_usd_minor) VALUES(a.ambassador_id,a.mode,a.creator_id,0,0,0) ON CONFLICT DO NOTHING;
 UPDATE ambassador_customer_totals SET qualifying_purchases=qualifying_purchases+delta_count,sales_usd_minor=sales_usd_minor+delta_count*a.purchase_usd_minor,reward_usd_minor=reward_usd_minor+NEW.amount_usd_minor WHERE ambassador_id=a.ambassador_id AND mode=a.mode AND creator_id=a.creator_id RETURNING * INTO people;
 delta_unique:=(people.qualifying_purchases>0)::int-((people.qualifying_purchases-delta_count)>0)::int;
 INSERT INTO ambassador_progress_totals(ambassador_id,mode,qualifying_purchases,qualifying_customers,sales_usd_minor,reward_usd_minor) VALUES(a.ambassador_id,a.mode,0,0,0,0) ON CONFLICT DO NOTHING;
 UPDATE ambassador_progress_totals SET qualifying_purchases=qualifying_purchases+delta_count,qualifying_customers=qualifying_customers+delta_unique,sales_usd_minor=sales_usd_minor+delta_count*a.purchase_usd_minor,reward_usd_minor=reward_usd_minor+NEW.amount_usd_minor WHERE ambassador_id=a.ambassador_id AND mode=a.mode;
 RETURN NULL;
END $$;
CREATE TRIGGER ambassador_progress_update AFTER INSERT ON ambassador_reward_entries FOR EACH ROW EXECUTE FUNCTION lae_ambassador_progress_update();
CREATE FUNCTION lae_ambassador_member_guard() RETURNS trigger LANGUAGE plpgsql AS $$
 DECLARE invitation ambassador_invitations; policy ambassador_program_settings;
 BEGIN
  PERFORM pg_advisory_xact_lock(hashtext('founding-100-members'));
  SELECT * INTO invitation FROM ambassador_invitations WHERE id=NEW.invitation_id FOR UPDATE;
  SELECT * INTO policy FROM ambassador_program_settings ORDER BY id DESC LIMIT 1;
  IF NOT policy.enabled OR NOT policy.terms_reviewed OR NOT policy.counting_rules_reviewed OR clock_timestamp()>=policy.ends_at OR NEW.settings_id<>policy.id OR NEW.terms_version<>policy.terms_version
   OR invitation.id IS NULL OR invitation.expires_at<=clock_timestamp() OR EXISTS(SELECT 1 FROM ambassador_invitation_revocations WHERE invitation_id=invitation.id)
   OR NOT EXISTS(SELECT 1 FROM creators WHERE id=NEW.artist_id AND encode(sha256(convert_to(lower(btrim(email)),'UTF8')),'hex')=invitation.email_hash)
  THEN RAISE EXCEPTION 'A verified invited account and approved programme terms are required'; END IF;
  RETURN NEW;
 END $$;
CREATE TRIGGER ambassador_member_guard BEFORE INSERT ON ambassador_members FOR EACH ROW EXECUTE FUNCTION lae_ambassador_member_guard();
CREATE FUNCTION lae_ambassador_allocation_guard() RETURNS trigger LANGUAGE plpgsql AS $$
 DECLARE policy ambassador_program_settings;
 BEGIN
  PERFORM pg_advisory_xact_lock(hashtext('ambassador-rewards:'||NEW.ambassador_id||':'||NEW.mode));
  SELECT * INTO policy FROM ambassador_program_settings WHERE id=NEW.settings_id;
  IF NOT policy.enabled OR NOT policy.terms_reviewed OR NOT policy.counting_rules_reviewed OR NEW.verified_at<policy.starts_at OR NEW.verified_at>=policy.ends_at
   OR EXISTS(SELECT 1 FROM ambassador_milestones WHERE ambassador_id=NEW.ambassador_id AND mode=NEW.mode AND stage=3)
   OR NOT EXISTS(SELECT 1 FROM lae_ambassador_purchase(NEW.order_id) e WHERE (e.ambassador_id,e.direct_id,e.creator_id,e.mode,e.purchase_usd_minor,e.verified_at)=(NEW.ambassador_id,NEW.direct_id,NEW.creator_id,NEW.mode,NEW.purchase_usd_minor,NEW.verified_at))
  THEN RAISE EXCEPTION 'Reward requires an eligible verified second-level purchase within the programme'; END IF;
  RETURN NEW;
 END $$;
CREATE TRIGGER ambassador_allocation_guard BEFORE INSERT ON ambassador_allocations FOR EACH ROW EXECUTE FUNCTION lae_ambassador_allocation_guard();
CREATE FUNCTION lae_ambassador_entry_guard() RETURNS trigger LANGUAGE plpgsql AS $$
 DECLARE allocation ambassador_allocations; target BIGINT; previous BIGINT;
 BEGIN
  SELECT * INTO allocation FROM ambassador_allocations WHERE order_id=NEW.order_id FOR UPDATE;
  SELECT COALESCE(SUM(amount_usd_minor),0) INTO previous FROM ambassador_reward_entries WHERE order_id=NEW.order_id;
  target:=CASE WHEN EXISTS(SELECT 1 FROM lae_ambassador_purchase(NEW.order_id)) THEN allocation.reward_usd_minor ELSE 0 END;
  IF NEW.amount_usd_minor<>target-previous THEN RAISE EXCEPTION 'Reward adjustment must reconcile to verified purchase evidence'; END IF;
  RETURN NEW;
 END $$;
CREATE TRIGGER ambassador_entry_guard BEFORE INSERT ON ambassador_reward_entries FOR EACH ROW EXECUTE FUNCTION lae_ambassador_entry_guard();
CREATE FUNCTION lae_ambassador_milestone_guard() RETURNS trigger LANGUAGE plpgsql AS $$
 DECLARE totals RECORD; policy ambassador_program_settings;
 BEGIN
  SELECT * INTO policy FROM ambassador_program_settings ORDER BY id DESC LIMIT 1;
  SELECT * INTO totals FROM lae_ambassador_totals(NEW.ambassador_id,NEW.mode);
  IF NEW.settings_id<>policy.id OR NEW.target_count<>policy.milestone_targets[NEW.stage] OR NEW.qualifying_creators<>totals.qualifying OR NEW.cumulative_reward_usd_minor<>totals.reward
   OR (SELECT COUNT(*) FROM ambassador_milestones WHERE ambassador_id=NEW.ambassador_id AND mode=NEW.mode AND stage<NEW.stage)<>NEW.stage-1
  THEN RAISE EXCEPTION 'Milestone requires actual qualifying indirect purchases under the recorded counting policy and prior milestones'; END IF;
  RETURN NEW;
 END $$;
CREATE TRIGGER ambassador_milestone_guard BEFORE INSERT ON ambassador_milestones FOR EACH ROW EXECUTE FUNCTION lae_ambassador_milestone_guard();
CREATE FUNCTION lae_ambassador_release_guard() RETURNS trigger LANGUAGE plpgsql AS $$
 DECLARE total RECORD; ceiling BIGINT; released BIGINT;
 BEGIN
  PERFORM pg_advisory_xact_lock(hashtext('ambassador-rewards:'||NEW.ambassador_id||':'||NEW.mode));
  SELECT * INTO total FROM lae_ambassador_totals(NEW.ambassador_id,NEW.mode);
  SELECT MAX(cumulative_reward_usd_minor) INTO ceiling FROM ambassador_milestones WHERE ambassador_id=NEW.ambassador_id AND mode=NEW.mode;
  SELECT COALESCE(SUM(amount_usd_minor),0) INTO released FROM ambassador_reward_releases WHERE ambassador_id=NEW.ambassador_id AND mode=NEW.mode;
  IF NEW.amount_usd_minor>LEAST(total.reward,COALESCE(ceiling,0))-released OR length(NEW.settlement_evidence_hash)<>64 THEN RAISE EXCEPTION 'Milestone release exceeds verified earned entitlement'; END IF;
  RETURN NEW;
 END $$;
CREATE TRIGGER ambassador_release_guard BEFORE INSERT ON ambassador_reward_releases FOR EACH ROW EXECUTE FUNCTION lae_ambassador_release_guard();
-- Financial reversals and risk holds append an offset, never erase earned history.
CREATE FUNCTION lae_ambassador_refund_adjustment() RETURNS trigger LANGUAGE plpgsql AS $$
 DECLARE purchase UUID; allocation ambassador_allocations; prior BIGINT; target BIGINT; event TEXT;
 BEGIN
  IF TG_TABLE_NAME='refund_complaints' THEN purchase:=NEW.artist_order_id;
  ELSIF TG_TABLE_NAME='refund_complaint_reviews' THEN SELECT artist_order_id INTO purchase FROM refund_complaints WHERE id=NEW.complaint_id;
  ELSE purchase:=NEW.order_id; END IF;
  SELECT * INTO allocation FROM ambassador_allocations WHERE order_id=purchase;
  IF allocation.order_id IS NULL THEN RETURN NEW; END IF;
  PERFORM pg_advisory_xact_lock(hashtext('ambassador-rewards:'||allocation.ambassador_id||':'||allocation.mode));
  SELECT COALESCE(SUM(amount_usd_minor),0) INTO prior FROM ambassador_reward_entries WHERE order_id=purchase;
  target:=CASE WHEN EXISTS(SELECT 1 FROM lae_ambassador_purchase(purchase)) THEN allocation.reward_usd_minor ELSE 0 END;
  event:='financial:'||TG_TABLE_NAME||':'||txid_current()||':'||md5(row_to_json(NEW)::text);
  IF target<>prior THEN INSERT INTO ambassador_reward_entries(order_id,event_key,amount_usd_minor,reason) VALUES(purchase,event,target-prior,'adjustment') ON CONFLICT DO NOTHING; END IF;
  RETURN NEW;
 END $$;
DO $$ DECLARE name TEXT; BEGIN
 FOREACH name IN ARRAY ARRAY['payment_product_reversals','prepaid_risk_events','payment_refund_cases','refund_complaints','refund_complaint_reviews'] LOOP
  EXECUTE format('CREATE TRIGGER %I AFTER INSERT OR UPDATE ON %I FOR EACH ROW EXECUTE FUNCTION lae_ambassador_refund_adjustment()',name||'_ambassador_adjustment',name);
 END LOOP;
END $$;
DO $$ DECLARE name TEXT; BEGIN
 FOREACH name IN ARRAY ARRAY['ambassador_program_settings','ambassador_slots','ambassador_invitations','ambassador_invitation_revocations','ambassador_members','ambassador_risk_reviews','ambassador_allocations','ambassador_reward_entries','ambassador_milestones','ambassador_reward_releases'] LOOP
  EXECUTE format('CREATE TRIGGER %I BEFORE UPDATE OR DELETE ON %I FOR EACH ROW EXECUTE FUNCTION lae_reject_history_mutation()',name||'_immutable',name);
 END LOOP;
END $$;

CREATE FUNCTION lae_ambassador_policy_guard() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE prior ambassador_program_settings;
BEGIN
 SELECT * INTO prior FROM ambassador_program_settings ORDER BY id DESC LIMIT 1;
 IF EXISTS(SELECT 1 FROM ambassador_allocations) AND (NEW.counting_mode IS DISTINCT FROM prior.counting_mode OR NEW.milestone_targets IS DISTINCT FROM prior.milestone_targets)
 THEN RAISE EXCEPTION 'Counting rules cannot reinterpret existing rewards; use a reviewed forward transition'; END IF;
 RETURN NEW;
END $$;
CREATE TRIGGER ambassador_policy_guard BEFORE INSERT ON ambassador_program_settings FOR EACH ROW EXECUTE FUNCTION lae_ambassador_policy_guard();
