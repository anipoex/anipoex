package com.anipoex.next

import java.io.File
import kotlin.io.path.createTempDirectory
import kotlin.test.Test
import kotlin.test.assertEquals
import kotlin.test.assertNull

class SavedFileTest {
  private val file = File(createTempDirectory("saved").toFile(), "new/options.properties")

  @Test
  fun choicesSurviveARestart() {
    SavedFile(file).write("mangaList", """{"title":"está = así: \\"}""")
    SavedFile(file).write("other", "2")
    assertEquals("""{"title":"está = así: \\"}""", SavedFile(file).read("mangaList"))
    assertEquals("2", SavedFile(file).read("other"))
  }

  @Test
  fun aBrokenFileIsAnEmptyOne() {
    file.parentFile.mkdirs()
    file.writeText("a=\\u00zz")
    assertNull(SavedFile(file).read("a"))
  }
}
