import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { mapProductEventToCharacter } from "../src/lib/v4/character-machine.ts";
import { transitionAssistant } from "../src/lib/v4/assistant-machine.ts";

describe("Asa v4 character state machine", () => {
  it("maps user_typing to Tali typing and returns to idle after 1.5s", () => {
    const s = mapProductEventToCharacter({ type: "user_typing" }, "talk");
    assert.equal(s.who, "tali");
    assert.equal(s.mood, "typing");
    assert.equal(s.returnAfterMs, 1500);
    assert.equal(s.returnTo?.mood, "idle");
  });

  it("maps waiting room enter -> Milo waiting and admitted -> Milo wave", () => {
    const w = mapProductEventToCharacter({ type: "waiting_room_enter" }, "meet");
    assert.equal(w.who, "mimo");
    assert.equal(w.mood, "waiting");
    assert.equal(w.returnAfterMs, null);

    const a = mapProductEventToCharacter({ type: "waiting_room_admitted" }, "meet");
    assert.equal(a.who, "mimo");
    assert.equal(a.mood, "wave");
    assert.equal(a.returnAfterMs, 1800);
  });

  it("maps task_completed to Tali happy for 1.8s", () => {
    const s = mapProductEventToCharacter({ type: "task_completed" }, "talk");
    assert.equal(s.who, "tali");
    assert.equal(s.mood, "happy");
    assert.equal(s.returnAfterMs, 1800);
    assert.equal(s.returnTo?.mood, "idle");
  });

  it("maps meeting assistant events to Milo listening/typing/nod/paused", () => {
    assert.equal(mapProductEventToCharacter({ type: "assistant_listening" }, "meet").mood, "listening");
    const note = mapProductEventToCharacter({ type: "assistant_note_taking" }, "meet");
    assert.equal(note.who, "mimo");
    assert.equal(note.mood, "typing");
    assert.equal(note.returnTo?.mood, "listening");

    const nod = mapProductEventToCharacter({ type: "assistant_decision_logged" }, "meet");
    assert.equal(nod.mood, "nod");
    assert.equal(nod.returnTo?.mood, "listening");

    const paused = mapProductEventToCharacter({ type: "assistant_paused" }, "meet");
    assert.equal(paused.mood, "paused");
  });

  it("maps summary_delivered to Duo celebrate+happy", () => {
    const s = mapProductEventToCharacter({ type: "summary_delivered" }, "talk");
    assert.equal(s.who, "duo");
    assert.deepEqual(s.duoMoods, ["celebrate", "happy"]);
  });

  it("maps error_occurred to active entry character sorry and connection_lost to duo offline", () => {
    const errTalk = mapProductEventToCharacter({ type: "error_occurred" }, "talk");
    assert.equal(errTalk.who, "tali");
    assert.equal(errTalk.mood, "sorry");

    const errMeet = mapProductEventToCharacter({ type: "error_occurred" }, "meet");
    assert.equal(errMeet.who, "mimo");
    assert.equal(errMeet.mood, "sorry");

    const off = mapProductEventToCharacter({ type: "connection_lost" }, "talk");
    assert.equal(off.who, "duo");
    assert.equal(off.offline, true);
  });
});

describe("Asa v4 AI assistant state machine", () => {
  it("follows the exact lifecycle off -> invited -> awaiting_consent -> listening <-> paused -> writing -> draft_ready -> approved -> published", () => {
    let s = transitionAssistant("off", "INVITE");
    assert.equal(s, "invited");
    s = transitionAssistant(s, "REQUEST_CONSENT");
    assert.equal(s, "awaiting_consent");
    s = transitionAssistant(s, "GRANT_CONSENT");
    assert.equal(s, "listening");
    s = transitionAssistant(s, "PAUSE");
    assert.equal(s, "paused");
    s = transitionAssistant(s, "RESUME");
    assert.equal(s, "listening");
    s = transitionAssistant(s, "FINISH_MEETING");
    assert.equal(s, "writing");
    s = transitionAssistant(s, "DRAFT_READY");
    assert.equal(s, "draft_ready");
    s = transitionAssistant(s, "HOST_APPROVE");
    assert.equal(s, "approved");
    s = transitionAssistant(s, "PUBLISH");
    assert.equal(s, "published");
  });
});
