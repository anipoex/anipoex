---
type: In-memory Store
title: Extensions
description: The extension list, rebuilt from the added repos and what is installed on the device; not persisted itself.
resource: ../../apps/expo/src/features/extensions/state/extensions.ts
tags: [extensions]
generated: { by: claude-code/claude-sonnet-5-5, at: 2026-10-18T00:00:00Z }
---

Starts empty and is built at launch: the phones' Extensions tab loads it as it mounts, and the
desktop app checks once online, quietly (no error shown, nothing changed unless the device and
every repo answered). Opening the Extensions tab (or "Check for updates") rebuilds the list of
[extensions](../concepts/extension.md): each added repo's index, merged with what is
installed on the device. Install, Update, Update all and Uninstall change the device, then
rebuild the list. Nothing in the list is persisted: the device itself is the record of
what is installed, and the repos the user added are the only thing kept between launches.

The native apps differ in one thing: they keep what is installed under `device.extensions`,
without the icons, as the engine last said it. So the update count at launch, which asks only
the repos, needs no engine; opening the tab asks the engine and corrects it.

An extension has at most one install or removal running at a time; a second tap on the
same one is ignored. A failure is shown as a toast, never thrown at the button.
