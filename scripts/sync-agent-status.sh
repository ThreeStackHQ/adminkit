#!/bin/bash
# Sync agent status from session files to the office_presence DB table.
# Runs on the HOST (not in Docker) via cron every 30 seconds.
# The backend reads presence from DB, so this bridges the gap.

DB_CONTAINER="msskooocg8k48kwc00cwgw48"

# Agent session directories on host
declare -A AGENTS=(
  ["quint"]="/home/quint/.openclaw/agents/main/sessions"
  ["corey"]="/home/quint/sonnet-agents/.openclaw/agents/corey/sessions"
  ["pixie"]="/home/quint/sonnet-agents/.openclaw/agents/pixie/sessions"
  ["wally"]="/home/quint/sonnet-agents/.openclaw/agents/wally/sessions"
  ["sage"]="/home/quint/.openclaw/agents/sage/sessions"
  ["bolt"]="/home/quint/.openclaw/agents/bolt/sessions"
  ["wren"]="/home/quint/.openclaw/agents/wren/sessions"
)

for agent in "${!AGENTS[@]}"; do
  session_dir="${AGENTS[$agent]}"
  
  if [ ! -d "$session_dir" ]; then
    status="offline"
    task=""
  else
    # Find newest .jsonl file
    newest=$(ls -t "$session_dir"/*.jsonl 2>/dev/null | head -1)
    
    if [ -z "$newest" ]; then
      status="offline"
      task=""
    else
      # Check age in minutes
      age_seconds=$(( $(date +%s) - $(stat -c %Y "$newest") ))
      age_minutes=$(( age_seconds / 60 ))
      
      if [ $age_minutes -lt 5 ]; then
        status="working"
      elif [ $age_minutes -lt 15 ]; then
        status="idle"
      else
        status="offline"
      fi
      
      # Try to extract last task from session
      task=$(tail -5 "$newest" 2>/dev/null | grep -o '"command":"[^"]*"' | tail -1 | sed 's/"command":"//;s/"//' | head -c 60)
    fi
  fi
  
  # Upsert into office_presence (agents use platform='agent')
  docker exec "$DB_CONTAINER" psql -U opshub codevier_ops_hub -c "
    INSERT INTO office_presence (user_id, platform, last_activity, last_action, updated_at)
    VALUES ('$agent', 'agent', NOW(), '$status|$task', NOW())
    ON CONFLICT (user_id, platform)
    DO UPDATE SET last_activity = NOW(), last_action = '$status|$task', updated_at = NOW();
  " > /dev/null 2>&1
done
