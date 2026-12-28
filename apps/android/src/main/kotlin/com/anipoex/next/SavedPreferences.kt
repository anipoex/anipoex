package com.anipoex.next

import android.content.Context
import androidx.core.content.edit
import com.anipoex.shared.Saved

class SavedPreferences(context: Context) : Saved {
  private val preferences = context.getSharedPreferences("options", Context.MODE_PRIVATE)

  override fun read(key: String): String? = preferences.getString(key, null)

  override fun write(key: String, value: String) = preferences.edit { putString(key, value) }
}
