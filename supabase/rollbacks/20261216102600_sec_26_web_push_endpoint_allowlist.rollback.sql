-- Rollback SEC-26
drop trigger if exists aa_validate_push_subscription_endpoint on public.push_subscriptions;
drop function if exists private.validate_push_subscription_endpoint();
drop function if exists private.is_allowed_web_push_endpoint(text);
