#!/usr/bin/env bash
set -euo pipefail

image=${1:-home-planner:local}
container="home-planner-ci-${GITHUB_RUN_ID:-$$}-${RANDOM}"
trap 'docker rm -f "$container" >/dev/null 2>&1 || true' EXIT

# Match the Unraid runtime user and filesystem restrictions. No host ports,
# real household volume, Tailscale identity, or network access are used here.
docker run --detach --name "$container" --network none --user 99:100 \
  --read-only --cap-drop ALL --security-opt no-new-privileges:true \
  --pids-limit 128 --memory 1g --cpus 2 --init \
  --tmpfs /data:rw,noexec,nosuid,size=64m,uid=99,gid=100,mode=0700 \
  --tmpfs /tmp:rw,noexec,nosuid,size=16m \
  --env APP_ORIGIN=https://recipes.ci-example.ts.net \
  "$image" >/dev/null

for attempt in $(seq 1 30); do
  if docker exec "$container" node --input-type=module -e '
    import assert from "node:assert/strict";
    const get = (path) => fetch(`http://127.0.0.1:3000${path}`, {signal: AbortSignal.timeout(1500)});
    const health = await get("/api/health");
    assert.equal(health.status, 200);
    assert.equal((await health.json()).ok, true);
    const session = await get("/api/session");
    assert.equal(session.status, 401);
    assert.equal((await session.json()).needsSetup, true);
    assert.equal((await get("/private-data/kitchen-migration.json")).status, 404);
    assert.equal((await get("/.env")).status, 404);
    assert.equal((await get("/api/sync")).status, 401);
    const page = await get("/");
    assert.equal(page.status, 200);
    const html = await page.text();
    assert.match(html, /<title>Home Planner<\/title>/);
    assert.match(html, /\/assets\/[^" ]+\.js/);
    const worker = await get("/sw.js");
    assert.equal(worker.status, 200);
    assert.match(await worker.text(), /\/assets\/[^" ]+\.js/);
  ' >/dev/null 2>&1; then
    echo 'Production container passed: SQLite startup, private API, web app, and offline shell.'
    setup_code=$(docker logs "$container" 2>/dev/null | sed -n 's/^FIRST-TIME SETUP CODE: //p' | head -n 1)
    test -n "$setup_code"
    docker exec --env SETUP_CODE="$setup_code" "$container" node --input-type=module -e '
      import assert from "node:assert/strict";
      const origin="https://recipes.ci-example.ts.net";
      const setup=await fetch("http://127.0.0.1:3000/api/setup",{method:"POST",headers:{Origin:origin,"Content-Type":"application/json"},body:JSON.stringify({code:process.env.SETUP_CODE,username:"smoke",name:"Smoke test",password:"container-smoke-only-password"})});
      assert.equal(setup.status,201);
      const cookie=setup.headers.get("set-cookie").split(";")[0];
      const call=(url,body)=>fetch(`http://127.0.0.1:3000${url}`,{method:body?"POST":"GET",headers:{cookie,Origin:origin,"Content-Type":"application/json"},body:body?JSON.stringify(body):undefined});
      const state=await(await call("/api/calendar/state")).json();
      const event=await call("/api/calendar/events",{calendarId:state.calendars[0].id,title:"Container event",start:"2026-10-20T10:00:00-05:00",end:"2026-10-20T10:15:00-05:00",allDay:false,repeat:"none"});
      assert.equal(event.status,201);
      const result=await(await call("/api/calendar/events?from=2026-10-19&to=2026-10-26")).json();
      assert.equal(result.errors.length,0);assert.equal(result.events[0].title,"Container event");
      assert.equal((await call("/api/sync")).status,200);
    '
    echo 'Shared authentication, calendar worker and kitchen API passed.'
    exit 0
  fi
  if [ "$(docker inspect --format '{{.State.Running}}' "$container")" != "true" ]; then
    break
  fi
  sleep 1
done

echo 'Production container did not pass startup checks.' >&2
docker logs "$container" >&2
exit 1
