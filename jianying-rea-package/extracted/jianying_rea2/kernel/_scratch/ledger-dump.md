# agent_adoption_ledger.db

tables: tool_call_results, adoption_records, card_candidates, material_adoption_candidates, material_adoption_candidate_items, section_facts, agent_action_tracking_snapshots

## tool_call_results  rows=0
cols: tool_call_id, raw_tool_call_id, project_id, draft_id, tid, conversation_id, section_id, local_section_id, context_json, status, error_code, error_msg, updated_at

## adoption_records  rows=0
cols: record_id, project_id, draft_id, tid, tool_call_id, tool_name, section_id, local_section_id, before_action_id, after_action_id, change_kind, object_type, object_id, relation_target_type, relation_target_id, capability, property_path, before_digest, after_digest, projection_version, catalog_version, status, attribution_json, created_at_ms, updated_at_ms

## card_candidates  rows=0
cols: card_id, raw_card_id, project_id, draft_id, tid, tool_call_id, message_id, section_id, local_section_id, tool_name, updated_at

## material_adoption_candidates  rows=0
cols: candidate_token, idempotency_key, project_id, tool_call_id, tool_name, context_json, baseline_material_ids_json, baseline_captured, status, created_at

## material_adoption_candidate_items  rows=0
cols: candidate_token, alias_type, alias_value, material_type, material_name

## section_facts  rows=0
cols: section_key, project_id, draft_id, tid, conversation_id, local_conversation_id, section_id, local_section_id, status, intent, denominator

## agent_action_tracking_snapshots  rows=0
cols: snapshot_key, project_id, draft_id, tid, action_id, context_json, payload_json, created_at
