# YEMZY EDGE Trading Plans backend setup

The Trading Plans UI and backend source are added on the \`development\` branch. The hosted database and Edge Function are intentionally not changed by this commit.

## Required backend activation

1. Review and apply \`supabase/migrations/20261225160000_create_ai_interpreted_trading_plans.sql\` to the YEMZY EDGE Supabase project (\`xurhxawjyzqfiboouoci\`) after approval.
2. Deploy \`supabase/functions/interpret-trading-plan/index.ts\` as the \`interpret-trading-plan\` Edge Function with JWT verification enabled.
3. Add \`OPENAI_API_KEY\` as a Supabase Edge Function secret. Never put this key in frontend code or commit it to Git.
4. Optional: set \`OPENAI_MODEL\` to a model enabled for the project's OpenAI API account. The function defaults to \`gpt-6.3-astra\`.
5. Verify the function with an authenticated user session and a sample plan before testing the complete save/review flow.

The function verifies the caller's Supabase access token and uses the OpenAI Responses API with strict structured output. It does not save the plan itself. The authenticated client saves only after the trader reviews and confirms the interpretation.

## Data and safety model

- \`trading_plans\` stores the trader's exact original writing and the latest interpretation.
- \`trading_plan_versions\` stores snapshots whenever a plan is saved, so earlier confirmed versions remain available.
- Both tables use row-level security tied to \`auth.uid()\`.
- \`save_trading_plan\` is a SECURITY INVOKER function. It writes the plan and its version snapshot in one database transaction.
- The AI interpreter extracts only what the trader stated. Missing or ambiguous details are not filled in with assumptions.
- AI output remains unconfirmed until the trader reviews and confirms it.
- No trading execution, market prediction, or profitability judgement is performed.

## Current status

Frontend source, SQL migration, and Edge Function source are committed to the development branch. The database migration, function deployment, and secret configuration still require explicit approval and activation.
