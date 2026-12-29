package com.anipoex.ui.shell

import androidx.compose.material3.AlertDialog
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import com.anipoex.shared.community.Confirm

@Composable
internal fun Ask(what: Confirm, onCancel: () -> Unit, onConfirm: () -> Unit) {
  AlertDialog(
    onDismissRequest = onCancel,
    title = { Text(what.title) },
    text = what.description?.let { { Text(it) } },
    dismissButton = { TextButton(onCancel) { Text(what.cancel) } },
    confirmButton = {
      val colors = MaterialTheme.colorScheme
      TextButton(
        onConfirm,
        colors = ButtonDefaults.textButtonColors(contentColor = if (what.destructive) colors.error else colors.primary),
      ) {
        Text(what.confirm)
      }
    },
  )
}
