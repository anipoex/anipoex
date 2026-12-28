package com.anipoex.shared.library

import java.text.Normalizer

internal actual fun String.decomposed(): String = Normalizer.normalize(this, Normalizer.Form.NFD)
