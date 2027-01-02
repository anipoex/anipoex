package com.anipoex.shared.library

import com.anipoex.shared.anilist.AniList
import com.anipoex.shared.anilist.Device
import com.anipoex.shared.anilist.FakeAniList
import com.anipoex.shared.anilist.json
import com.anipoex.shared.anilist.viewer
import com.anipoex.shared.session.Session
import com.anipoex.shared.tracking.Notes
import com.apollographql.apollo.api.http.HttpResponse
import kotlinx.coroutines.Job
import kotlinx.coroutines.cancelAndJoin
import kotlinx.coroutines.flow.first
import kotlinx.coroutines.plus
import kotlinx.coroutines.test.TestScope
import kotlinx.serialization.json.JsonElement
import kotlinx.serialization.json.JsonPrimitive
import kotlinx.serialization.json.jsonArray
import kotlinx.serialization.json.jsonPrimitive

/** An account as AniList keeps it: an entry is in a custom list by the list's position. */
internal class FakeAccount(var names: List<String>, manga: Iterable<Int>) {
  class Row(
    var status: String = "CURRENT",
    var progress: Int = 5,
    var held: Set<Int> = emptySet(),
    var finished: Int? = null,
    var score: Double = 0.0,
  )

  var user = 7
  var scale = "POINT_10"
  val rows = manga.associateWith { Row() }.toMutableMap()

  /** The manga of each save and delete, in the order they came. */
  val changed = mutableListOf<Int>()

  /** Answers in the account's place, when it gives anything. */
  var instead: suspend (operation: String, manga: Int?) -> HttpResponse? = { _, _ -> null }

  val aniList: FakeAniList = FakeAniList { answer(it) }

  fun lists(manga: Int) = names.filterIndexed { at, _ -> at in rows.getValue(manga).held }

  fun hold(manga: Int, vararg lists: String) {
    rows.getValue(manga).held = lists.map(names::indexOf).toSet()
  }

  private suspend fun answer(operation: String): HttpResponse {
    if (operation == "Viewer") return viewer(user)
    val sent = aniList.variables.getValue(operation)
    val manga = sent["mediaId"]?.int() ?: sent["id"]?.int()?.minus(1000)
    if (operation == "SaveTracking" || operation == "DeleteTracking") changed += manga!!
    instead(operation, manga)?.let { return it }
    return when (operation) {
      "Library" ->
        library(group("All", false, *rows.keys.map(::shown).toTypedArray()), custom = names, user = user, scale = scale)
      "SaveTracking" -> {
        val row = rows.getOrPut(manga!!) { Row(progress = 0) }
        sent["status"]?.let { row.status = it.jsonPrimitive.content }
        sent["progress"]?.let { row.progress = it.int() }
        sent["score"]?.let { row.score = it.jsonPrimitive.content.toDouble() }
        sent["customLists"]?.let { lists -> row.held = lists.strings().map(names::indexOf).toSet() }
        json(200, """{"data":{"SaveMediaListEntry":${shown(manga)}}}""")
      }
      "DeleteTracking" -> {
        rows -= manga!!
        json(200, """{"data":{"DeleteMediaListEntry":{"__typename":"Deleted","deleted":true}}}""")
      }
      "SetCustomLists" -> {
        names = sent.getValue("names").strings()
        json(200, """{"data":{"UpdateUser":{"__typename":"User","id":7}}}""")
      }
      else -> error(operation)
    }
  }

  private fun shown(manga: Int) =
    rows.getValue(manga).let {
      entry(manga, it.status, "Manga $manga", it.progress, it.score, lists(manga).distinct(), 40, it.finished)
    }

  private fun JsonElement.int() = jsonPrimitive.content.toInt()

  private fun JsonElement.strings() = jsonArray.map { (it as JsonPrimitive).content }
}

/** The app on one device; opening it again finds what the last run left. */
internal class Reopening(private val account: FakeAccount) {
  private val device = Device()
  private val notes = Notes()

  class App(val library: Library, private val running: Job) {
    fun form(manga: Int) = library.tracking(manga)!!

    fun waiting() = library.state.value.waiting.map { it.manga }

    suspend fun close() = running.cancelAndJoin()
  }

  suspend fun open(scope: TestScope): App {
    val client = AniList(device, account.aniList)
    val running = Job(scope.backgroundScope.coroutineContext[Job])
    val inside = scope.backgroundScope + running
    val session = Session(MemoryStore("abc"), "5", client, inside)
    val app = App(AniListLibrary(client, session, notes, inside), running)
    app.library.state.first { !it.loading && !it.refreshing && it.lists.isNotEmpty() }
    return app
  }
}
