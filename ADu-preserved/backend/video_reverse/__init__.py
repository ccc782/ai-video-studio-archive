"""Video → template reverse engineering (prototype, adudir-83 11-11).

A reference video is measured into a blueprint (shots, cut cadence, overlays such as titles and their font changes,
letterbox masks, camera moves, music beats); the blueprint and the person's own footage and words are then written
as an ADuDir engine project (composition.html plus pages). Only rhythm and structure are taken from the reference:
the film made is the person's own (footage, words, music choice), never a copy of the reference's pictures.

Stages (analyze.py): frames (decode) → measure (cuts, letterbox, overlays) → text (titles, captions and corner marks
by their still, text-shaped edges) → shot_vote (boundaries by vote inside the visible picture) → transitions
(dissolves, fades) → camera_motion (moves and eases) → content (what each shot shows, what its slot asks for) → music
(beat map) → slots (what a person fills; `describe`). The blueprint's format: SCHEMA.md (reverse-blueprint/1). build.py picks footage by those descriptors and writes the
project. Code absorbed from ReelMimic, rea-video and vvv lives in third_party/ with its licenses; see NOTICES.md.
"""
