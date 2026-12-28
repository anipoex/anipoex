package com.anipoex.next

import java.io.File

internal val onWindows = System.getProperty("os.name").startsWith("Windows")

/** On the Mac it is developed on, the project's own build folder. */
internal val appData =
  if (onWindows) File(System.getenv("LOCALAPPDATA"), "Anipoex Next") else File("build").absoluteFile
