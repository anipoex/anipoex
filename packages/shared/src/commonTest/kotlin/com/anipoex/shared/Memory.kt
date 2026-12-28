package com.anipoex.shared

internal class Memory(vararg values: Pair<String, String>) : Saved {
  private val values = mutableMapOf(*values)

  override fun read(key: String) = values[key]

  override fun write(key: String, value: String) {
    values[key] = value
  }
}
