#if os(macOS)
  import SwiftUI

  /// A month to pick a day from, as on iOS: AppKit's own comes at one size, too small here.
  struct MonthCalendar: View {
    @Binding var date: Date
    let calendar: Calendar
    @State private var month: Date

    private static let cell: CGFloat = 36
    private static let gap: CGFloat = 10
    static let width = cell * 7 + gap * 6

    init(date: Binding<Date>, calendar: Calendar) {
      _date = date
      self.calendar = calendar
      _month = State(initialValue: date.wrappedValue)
    }

    var body: some View {
      let first = calendar.dateInterval(of: .month, for: month)!.start
      let days = calendar.range(of: .day, in: .month, for: month)!.count
      let blanks = (calendar.component(.weekday, from: first) - calendar.firstWeekday + 7) % 7
      let columns = Array(repeating: GridItem(.fixed(Self.cell), spacing: Self.gap), count: 7)
      VStack(spacing: 8) {
        HStack(spacing: 4) {
          Text(first, format: .dateTime.month(.wide).year()).font(.app(.title3, .semibold))
            .accessibilityAddTraits(.isHeader)
          Spacer()
          Button("Previous month", systemImage: "chevron.left") { move(-1) }
          Button(app: "Today") { month = .now }
          Button("Next month", systemImage: "chevron.right") { move(1) }
        }
        .labelStyle(.iconOnly)
        .buttonStyle(.accessoryBar)
        LazyVGrid(columns: columns, spacing: 2) {
          ForEach(0..<7, id: \.self) { index in
            Text(calendar.shortStandaloneWeekdaySymbols[(index + calendar.firstWeekday - 1) % 7])
              .font(.app(.caption, .medium)).foregroundStyle(.secondary)
              .frame(height: 24)
              .accessibilityHidden(true)
          }
          ForEach(0..<(blanks + days), id: \.self) { index in
            if index < blanks {
              Color.clear
            } else {
              day(calendar.date(byAdding: .day, value: index - blanks, to: first)!)
            }
          }
        }
        // Six weeks tall in every month, so nothing under it moves.
        .frame(width: Self.width, height: 26 + (Self.cell + 2) * 6, alignment: .top)
      }
      .frame(width: Self.width)
      // The texts would name the days of the device's calendar.
      .environment(\.calendar, calendar)
      .onChange(of: date) { month = date }
    }

    private func move(_ months: Int) {
      month = calendar.date(byAdding: .month, value: months, to: month)!
    }

    private func day(_ day: Date) -> some View {
      let chosen = calendar.isDate(day, inSameDayAs: date)
      let today = calendar.isDateInToday(day)
      return Button {
        date = day
      } label: {
        Text(day, format: .dateTime.day())
          .font(.app(.title3, chosen || today ? .semibold : .regular)).monospacedDigit()
          .foregroundStyle(
            chosen ? AnyShapeStyle(Accent.shared.ink) : today ? AnyShapeStyle(.tint) : AnyShapeStyle(.primary))
          .frame(width: Self.cell, height: Self.cell)
          .background { if chosen { Circle().fill(.tint) } }
          .contentShape(.circle)
      }
      .buttonStyle(.plain)
      .accessibilityLabel(Text(day, format: .dateTime.weekday(.wide).day().month(.wide).year()))
      .accessibilityAddTraits(chosen ? .isSelected : [])
    }
  }

  /// AppKit's own, since a `DatePicker` takes no font on the Mac.
  struct DateField: NSViewRepresentable {
    let name: String
    @Binding var date: Date
    let calendar: Calendar

    func makeCoordinator() -> Coordinator { Coordinator() }

    func makeNSView(context: Context) -> NSDatePicker {
      let field = NSDatePicker()
      field.datePickerStyle = .textFieldAndStepper
      field.datePickerElements = .yearMonthDay
      field.calendar = calendar
      field.target = context.coordinator
      field.action = #selector(Coordinator.pick)
      field.setAccessibilityLabel(name)
      return field
    }

    func updateNSView(_ field: NSDatePicker, context: Context) {
      context.coordinator.onPick = { date = $0 }
      field.font = .app(.body)
      if field.dateValue != date { field.dateValue = date }
    }

    @MainActor final class Coordinator: NSObject {
      var onPick: (Date) -> Void = { _ in }

      @objc func pick(_ field: NSDatePicker) { onPick(field.dateValue) }
    }
  }
#endif
