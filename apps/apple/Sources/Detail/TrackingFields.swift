import Shared
import SwiftUI

/// One field's own page: nothing is saved until OK.
struct TrackingFieldPage: View {
  let library: LibraryModel
  let detail: DetailModel
  let manga: MangaDetail
  let field: TrackingField
  let onSave: () -> Void

  /// Nil while they load.
  @State private var read: ReadDates?

  var body: some View {
    let form = library.tracking(manga.id) ?? TrackingForm.empty
    let save = { (next: TrackingForm) in
      onSave()
      _ = library.library.save(manga: manga.id, before: form, after: next)
    }
    Group {
      switch field {
      case .status: StatusPage(form: form, total: manga.total, read: read, save: save)
      case .progress: ProgressPage(form: form, total: manga.total, read: read, save: save)
      case .score:
        if let scale = library.state.scale {
          ScorePage(before: form.score, scale: scale) { save(form.with(score: $0)) }
        }
      case .startedat: DatePage(title: "Start date", before: form.startedAt) { save(form.with(startedAt: .some($0))) }
      case .completedat: DatePage(title: "Finish date", before: form.completedAt) { save(form.with(completedAt: .some($0))) }
      default: ListsPage(library: library.library, before: form.lists, names: library.state.names) { save(form.with(lists: $0)) }
      }
    }
    .onAppear {
      // Only these can complete it, and each time asks AniList.
      if field == .status || field == .progress { detail.readDates(manga.id) { read = $0 } }
    }
  }
}

/// Cancel and OK, which lead back to the overview.
private struct Confirming: ViewModifier {
  let title: String
  let ready: Bool
  let onConfirm: () -> Void
  @Environment(\.dismiss) private var dismiss

  func body(content: Content) -> some View {
    content
      .sheetTitle(title)
      .navigationBarBackButtonHidden()
      .toolbar {
        ToolbarItem(placement: .cancellationAction) { Button("Cancel") { dismiss() } }
        ToolbarItem(placement: .confirmationAction) {
          Button("OK") {
            onConfirm()
            dismiss()
          }
          .disabled(!ready)
        }
      }
  }
}

extension View {
  /// On the Mac a sheet's `navigationTitle` renames the window, and stays after it closes.
  @ViewBuilder func sheetTitle(_ title: String) -> some View {
    #if os(macOS)
      VStack(spacing: 0) {
        Text(title).font(.headline).lineLimit(1).accessibilityAddTraits(.isHeader)
          .frame(maxWidth: .infinity, alignment: .leading)
          .padding([.horizontal, .top], 16)
        frame(maxHeight: .infinity)
      }
    #else
      navigationTitle(title).navigationBarTitleDisplayMode(.inline)
    #endif
  }

  /// For VoiceOver: what a choice changes elsewhere shows under it.
  fileprivate func announcing(_ effects: [String]) -> some View {
    onChange(of: effects) { _, next in
      if !next.isEmpty { AccessibilityNotification.Announcement(next.joined(separator: ", ")).post() }
    }
  }

  fileprivate func confirming(_ title: String, ready: Bool, onConfirm: @escaping () -> Void) -> some View {
    modifier(Confirming(title: title, ready: ready, onConfirm: onConfirm))
  }
}

/// Clears the field, under it like Delete under a form.
private struct RemoveButton: View {
  let onRemove: () -> Void
  @Environment(\.dismiss) private var dismiss

  var body: some View {
    Button("Remove", role: .destructive) {
      onRemove()
      dismiss()
    }
    .buttonStyle(.borderless)
    .tint(.red)
  }
}

private struct StatusPage: View {
  let form: TrackingForm
  let total: KotlinInt?
  let read: ReadDates?
  let save: (TrackingForm) -> Void
  @State private var status: ListStatus?

  init(form: TrackingForm, total: KotlinInt?, read: ReadDates?, save: @escaping (TrackingForm) -> Void) {
    self.form = form
    self.total = total
    self.read = read
    self.save = save
    _status = State(initialValue: form.status)
  }

  var body: some View {
    let change = form.changeStatus(status: status, total: total, today: DayKt.today(), read: read)
    Group {
      #if os(macOS)
        // Rows that take the click anywhere: a form's radio buttons don't.
        List(ListStatus.entries, id: \.self, selection: chosen) {
          Label($0.label, systemImage: $0.symbol).padding(.vertical, 5)
        }
        .scrollContentBackground(.hidden)
        .safeAreaInset(edge: .bottom) {
          Text(change.effects.joined(separator: "\n")).font(.footnote).foregroundStyle(.secondary)
            .frame(maxWidth: .infinity, alignment: .leading).padding(16)
        }
      #else
        Form {
          Section {
            Picker("Status", selection: $status) {
              ForEach(ListStatus.entries, id: \.self) {
                Label($0.label, systemImage: $0.symbol).tag(ListStatus?.some($0))
              }
            }
            .pickerStyle(.inline)
            .labelsHidden()
          } footer: {
            Text(change.effects.joined(separator: "\n"))
          }
        }
        .formStyle(.grouped)
      #endif
    }
    .announcing(change.effects)
    .confirming("Status", ready: change.ready) { save(change.form) }
  }

  #if os(macOS)
    /// A click under the rows would clear it.
    private var chosen: Binding<ListStatus?> { Binding(get: { status }, set: { status = $0 ?? status }) }
  #endif
}

private struct ProgressPage: View {
  let form: TrackingForm
  let total: KotlinInt?
  let read: ReadDates?
  let save: (TrackingForm) -> Void
  @State private var progress: Int
  /// Emptied to type another number, which isn't a zero.
  @State private var blank = false

  init(form: TrackingForm, total: KotlinInt?, read: ReadDates?, save: @escaping (TrackingForm) -> Void) {
    self.form = form
    self.total = total
    self.read = read
    self.save = save
    _progress = State(initialValue: Int(form.progress))
  }

  var body: some View {
    let change = form.changeProgress(progress: Int32(progress), total: total, today: DayKt.today(), read: read)
    let last = total?.intValue
    ScrollView {
      VStack(spacing: 16) {
        VStack(spacing: 2) {
          TextField("Chapters read", text: typed)
            .textFieldStyle(.plain)
            .font(.maple(.largeTitle, .bold))
            .multilineTextAlignment(.center)
            #if os(iOS)
              .keyboardType(.numberPad)
            #endif
          Text(last.map { "of \($0) chapters" } ?? "chapters read").font(.subheadline).foregroundStyle(.secondary)
        }
        HStack(spacing: 12) {
          step("One chapter less", "minus", to: progress - 1).buttonStyle(.bordered).disabled(progress <= 0)
          step("One chapter more", "plus", to: progress + 1).buttonStyle(.borderedProminent)
            .disabled(last.map { progress >= $0 } ?? false)
        }
        if let last { ProgressView(value: min(Double(progress), Double(last)), total: Double(last)).accessibilityHidden(true) }
        if !blank && !change.effects.isEmpty {
          Text(change.effects.joined(separator: "\n")).font(.footnote).foregroundStyle(.secondary)
            .frame(maxWidth: .infinity, alignment: .leading)
        }
      }
      .padding(16)
    }
    .announcing(blank ? [] : change.effects)
    .confirming("Progress", ready: change.ready && !blank) { save(change.form) }
  }

  private var typed: Binding<String> {
    Binding(
      get: { blank ? "" : "\(progress)" },
      set: { text in
        let next = Int(text.filter { ("0"..."9").contains($0) }.prefix(5))
        blank = next == nil
        if let next { progress = min(next, total?.intValue ?? next) }
      })
  }

  private func step(_ label: String, _ symbol: String, to next: Int) -> some View {
    Button {
      blank = false
      progress = min(next, total?.intValue ?? next)
    } label: {
      Label(label, systemImage: symbol).labelStyle(.iconOnly).frame(width: 48, height: 24)
    }
    .buttonBorderShape(.capsule)
    .controlSize(.large)
    .buttonRepeatBehavior(.enabled)
  }
}

private struct ScorePage: View {
  let before: Double
  let scale: ScoreScale
  let save: (Double) -> Void
  @State private var score: Double

  init(before: Double, scale: ScoreScale, save: @escaping (Double) -> Void) {
    self.before = before
    self.scale = scale
    self.save = save
    _score = State(initialValue: before)
  }

  var body: some View {
    let top = Double(scale.max)
    // Tenths added up drift: 0.1 three times isn't 0.3.
    let value = Binding(
      get: { score },
      set: { score = min(max(($0 / scale.step).rounded(), 0), top / scale.step) / (1 / scale.step).rounded() })
    ScrollView {
      VStack(spacing: 16) {
        Text("\(scale.label(score: score))/\(scale.max)").font(.maple(.largeTitle, .bold)).accessibilityHidden(true)
        Group {
          if scale.max > 10 {
            Slider(value: value, in: 0...top) { Text("Score") }.labelsHidden()
          } else {
            Stars(value: value, count: Int(scale.max), step: scale.step)
          }
        }
        .accessibilityLabel("Score")
        .accessibilityValue(score > 0 ? "\(scale.label(score: score)) of \(scale.max)" : "No score")
        RemoveButton { save(0) }.disabled(before == 0)
      }
      .padding(16)
      .frame(maxWidth: .infinity)
    }
    .confirming("Score", ready: score != before) { save(score) }
  }
}

/// A slider drawn as stars.
private struct Stars: View {
  @Binding var value: Double
  let count: Int
  let step: Double
  @State private var width: CGFloat = 1

  var body: some View {
    row("star", .secondary)
      .overlay {
        row("star.fill", .tint).mask(alignment: .leading) {
          Rectangle().frame(width: width * value / Double(count)).frame(maxWidth: .infinity, alignment: .leading)
        }
      }
      .frame(maxWidth: CGFloat(count) * 44)
      .onGeometryChange(for: CGFloat.self) { $0.size.width } action: { width = $0 }
      .contentShape(.rect)
      .gesture(
        DragGesture(minimumDistance: 0).onChanged {
          // Up: a touch anywhere on a star means that star.
          value = ($0.location.x / width * Double(count) / step).rounded(.up) * step
        }
      )
      .focusable()
      .onKeyPress(keys: [.leftArrow, .rightArrow]) {
        value += $0.key == .rightArrow ? step : -step
        return .handled
      }
      .accessibilityElement()
      .accessibilityAdjustableAction { value += $0 == .increment ? step : -step }
  }

  private func row(_ symbol: String, _ style: some ShapeStyle) -> some View {
    HStack(spacing: 0) {
      ForEach(0..<count, id: \.self) { _ in
        Image(systemName: symbol).resizable().scaledToFit().padding(3).frame(maxWidth: .infinity, maxHeight: 44)
      }
    }
    .foregroundStyle(style)
  }
}

private struct DatePage: View {
  let title: String
  let before: Day?
  let save: (Day?) -> Void
  @State private var date: Date

  /// AniList's dates are Gregorian, whatever calendar the device shows.
  private static let calendar = {
    var gregorian = Calendar(identifier: .gregorian)
    gregorian.locale = .current
    return gregorian
  }()

  init(title: String, before: Day?, save: @escaping (Day?) -> Void) {
    self.title = title
    self.before = before
    self.save = save
    let day = before ?? DayKt.today()
    let parts = DateComponents(year: Int(day.year), month: Int(day.month), day: Int(day.day))
    _date = State(initialValue: Self.calendar.date(from: parts) ?? .now)
  }

  var body: some View {
    let parts = Self.calendar.dateComponents([.year, .month, .day], from: date)
    let day = Day(year: Int32(parts.year!), month: Int32(parts.month!), day: Int32(parts.day!))
    ScrollView {
      VStack(spacing: 16) {
        #if os(macOS)
          MonthCalendar(date: $date, calendar: Self.calendar)
          HStack {
            DatePicker(title, selection: $date, displayedComponents: .date).datePickerStyle(.stepperField).labelsHidden()
              .environment(\.calendar, Self.calendar)
            Spacer()
            RemoveButton { save(nil) }.disabled(before == nil)
          }
          .frame(width: MonthCalendar.width)
        #else
          DatePicker(title, selection: $date, displayedComponents: .date).datePickerStyle(.graphical).labelsHidden()
          RemoveButton { save(nil) }.disabled(before == nil)
        #endif
      }
      .padding(16)
      .frame(maxWidth: .infinity)
    }
    .confirming(title, ready: day != before) { save(day) }
  }
}

private struct ListsPage: View {
  let library: any Library
  let before: [String]
  let names: [String]
  let save: ([String]) -> Void
  @State private var chosen: Set<String>

  init(library: any Library, before: [String], names: [String], save: @escaping ([String]) -> Void) {
    self.library = library
    self.before = before
    self.names = names
    self.save = save
    _chosen = State(initialValue: Set(before))
  }

  var body: some View {
    Form {
      Section {
        if names.isEmpty { Text("No custom lists yet").foregroundStyle(.secondary) }
        ForEach(names, id: \.self) { name in
          Toggle(
            name,
            isOn: Binding(
              get: { chosen.contains(name) },
              set: { if $0 { chosen.insert(name) } else { chosen.remove(name) } }))
        }
      }
      NewListSection(library: library, names: names) { chosen.insert($0) }
    }
    .formStyle(.grouped)
    .confirming("Custom lists", ready: chosen != Set(before)) { save(names.filter(chosen.contains)) }
  }
}

private struct NewListSection: View {
  let library: any Library
  let names: [String]
  let onCreated: (String) -> Void
  @State private var name = ""
  @State private var problem: String?
  @State private var busy = false

  var body: some View {
    Section {
      HStack {
        TextField("New list", text: $name)
          .onSubmit(create)
          .onChange(of: name) { problem = nil }
          .disabled(busy)
        if busy {
          ProgressView().controlSize(.small)
        } else {
          Button(action: create) {
            Label("Create list", systemImage: "plus.circle.fill").labelStyle(.iconOnly)
              #if os(iOS)
                .frame(width: 44, height: 44, alignment: .trailing)
                .contentShape(.rect)
              #endif
          }
          .buttonStyle(.borderless)
          .disabled(name.trimmingCharacters(in: .whitespaces).isEmpty)
        }
      }
    } footer: {
      if let problem { Text(problem).foregroundStyle(.red) }
    }
  }

  private func create() {
    if let error = ShelvesKt.listNameError(name: name, names: names) { return say(error) }
    busy = true
    WatchKt.createList(library, name: name) { error in
      busy = false
      if let error { return say(error) }
      onCreated(name.trimmingCharacters(in: .whitespaces))
      name = ""
    }
  }

  private func say(_ error: String) {
    problem = error
    AccessibilityNotification.Announcement(error).post()
  }
}
