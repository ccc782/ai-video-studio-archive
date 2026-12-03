# Project assets

Folders say what an asset is. Names say which one is in use. The script says what is current. Nothing is moved to record a status, so the project stays easy to find your way in however many versions pile up, and every later session attaches the same references.

## Folders

One folder per kind of thing. Create a folder when the first asset of that kind is made: generation (each batch entry too), `push_asset` and `import_url` take `folder`, a bin path whose missing bins are created. Where a tool has no `folder`, move the asset into its folder once it lands (`manage_media_pool` with `action: "move_assets"`). Add a folder when a new kind of thing appears, such as props that recur; never a folder for a status (locked, candidate, old) or for a story segment, because those change while the folders should not. Name folders in the user's language.

The usual set:

| Folder                | Holds                                                            |
| --------------------- | ---------------------------------------------------------------- |
| References / 参考资料 | What the user brings: reference films, photos, product material  |
| People / 人物         | Character sheets: the locked one and its candidates side by side |
| Places / 场景         | Scene plates, the same way                                       |
| Products / 产品       | Product sheets and states, when the film has a product           |
| Boards / 分镜         | Black-and-white boards                                           |
| Takes / 镜头          | Every generated clip, screen tests included                      |
| Sound / 声音          | Voice and music tries                                            |
| Script / 脚本         | The script, one text asset                                       |

Move an asset only when it belongs to another kind. Old versions stay where they are.

## Names

- **Locked references** get a short lower_snake name, `thing` or `thing_state`: `hero`, `hero_suit`, `bathroom`, `tube`, `towel_dull`, `towel_white`. One name, one image. Use the same name in the script, in the prompt (`@Image1 (hero)`) and as the asset's display name (`manage_media_pool` with `action: "rename_asset"`). Keep it ASCII because the prompt is English.
- **Candidates** keep the name, a number and a few words on their direction, in the user's language: `hero_candidate1_street-style` (`mia_候选1_街头风`, `apartment_候选2_暖色复古`). When the user picks one, rename it to the locked name; it stays in its folder.
- **Replacing a locked reference:** rename the old one with a suffix (`hero_old1`) and give the new one the locked name. The name always points at the image in use.
- **Boards and takes** carry the segment and a version or take number: `board_B_v21` (`分镜_B_v21`), `B2_shot3_take2`.

## Script

One text asset in the Script folder, updated in place: read it with `inspect_asset` (`includeText`) and replace its whole text with `edit_asset` (`action: "update"`, `text`, `expectedRevision`), keeping every part that did not change. Where `inspect_asset` has no `includeText` or `edit_asset` no `text`, the project cannot hold a text asset: keep the script as one complete message in the conversation, and send the whole updated script again whenever it changes. It holds:

- the script and the shot drafts;
- the reference list: one line per locked reference, what it defines and where it is used; one line per speaking character's voice description, copied word for word into every clip where they speak;
- the board in use for each segment;
- the generation and edit order: every clip, its length and how the cut uses it.

```
hero        Mike: face, hair, build, pajamas (A, B, C)
hero_suit   Mike in the white suit (C from 4 s)
bathroom    bathroom, empty plate (A)
tube        WYT tube: flip-top cap stays attached (all)
towel_dull → towel_white   towel, switches at the A cut near 4 s
```

## Rules

1. Attach only references with a locked name. The one exception is a screen test, which compares candidates.
2. Before each generation, read the script's reference list and find each name. If a name is missing or appears twice, or the project and the list disagree (the user may have moved or renamed something), ask the user; do not guess.
3. Open every prompt by saying what each attached reference defines (`ACTIVE REFERENCES` in video-gen's `references/seedance-prompt-writer.md`).
4. After a generation, check which references it actually used (`track_progress` with `action: "params"`). A take made with other references fails.
5. When a lock, a board in use or the cut's order changes, update the script in the same step.

A person or product the user will feature again: after locking, offer to save it to My Assets (`manage_character`, `manage_product`) and save only after they agree. Save the base image only; looks and states stay in this project.

## Sources

- Lock and name, the same name in every prompt: the tutorial 08:27, 15:59 and 17:56, and its blog, Step 2 (picked references are saved and referred to by their exact names); 20:08 a new image replaces the old reference under the same name; the short-drama tutorial 04:01–04:34 names every reference clearly so an old version is not used. ChatCut production 2026-11-15 used `hero`, `bathroom`, `tube`, `towel_dull`, `towel_white`, `home`, `street` in every prompt and both later scenes held identity on the first draft.
- Folders by kind, not by status or segment: ChatCut production 2026-11-16 to 11-18, where status and segment folders grew to 21 folders and 121 assets with 9 in use; 114 media-pool calls went to sorting, 43 of them moving old versions into an "old" folder, and the segment names changed 18 times.
- The script updated in place: `edit_asset` update tested 2026-11-18 (same asset, new text). Generation and edit order: the short-drama tutorial's screenwriter skill, output template.
- Rename and move actions: `manage_media_pool` tool contract; `folder`: the generation, `push_asset` and `import_url` contracts (2026-11-17).
