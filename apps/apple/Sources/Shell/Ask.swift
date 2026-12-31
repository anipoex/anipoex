import Shared
import SwiftUI

extension View {
  /// Asks while there is something to ask.
  func ask(
    _ what: Binding<Confirm?>, onCancel: @escaping () -> Void = {}, onConfirm: @escaping () -> Void
  ) -> some View {
    alert(
      what.wrappedValue?.title ?? "",
      isPresented: Binding(get: { what.wrappedValue != nil }, set: { if !$0 { what.wrappedValue = nil } }),
      presenting: what.wrappedValue
    ) { what in
      Button(what.confirm, role: what.destructive ? .destructive : nil, action: onConfirm)
      Button(what.cancel, role: .cancel, action: onCancel)
    } message: {
      if let description = $0.description_ { Text(description) }
    }
  }

  /// Says it once, unless something over this view has to.
  func tell(_ problem: Binding<String?>, when here: Bool = true) -> some View {
    alert(
      problem.wrappedValue ?? "",
      isPresented: Binding(get: { here && problem.wrappedValue != nil }, set: { if !$0 { problem.wrappedValue = nil } })
    ) {}
  }
}
