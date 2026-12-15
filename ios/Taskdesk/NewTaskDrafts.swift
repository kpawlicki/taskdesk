import Foundation

/// New tasks that did not start, waiting for New task (web/newdraft.ts). A start can fail long after the next New task
/// opened: the failed text joins this list and never replaces the text being typed. Pure, tested.
/// The list is saved on this phone (`Store.waitingDrafts`), so it outlives the app (#3123).
struct WaitingDraft: Equatable, Codable {
    var text: String
    /// The id of the task that did not start: the same text sent again keeps it (and so its Idempotency-Key, #984).
    var id: String
    var projectId: String?
    var error: String? = nil

    /// Saved without the error (as web/newdraft.ts `saveWaiting`): it was about that try, not the draft.
    private enum CodingKeys: String, CodingKey { case text, id, projectId }

    /// What an empty New task opens with: the first draft of that project (any draft without one). It stays on the
    /// list until New task starts it or the person clears its text, so Cancel loses nothing (#3123).
    static func first(_ list: [WaitingDraft], project: String?) -> WaitingDraft? {
        list.first { project == nil || $0.projectId == project }
    }

    /// Started (it comes back if the start fails) or cleared: off the list.
    static func drop(_ list: inout [WaitingDraft], id: String) { list.removeAll { $0.id == id } }

    static let savedKey = "newTask.waiting"
    static func saved(_ defaults: UserDefaults = .standard) -> [WaitingDraft] {
        defaults.data(forKey: savedKey).flatMap { try? JSONDecoder().decode([WaitingDraft].self, from: $0) } ?? []
    }
    static func save(_ list: [WaitingDraft], _ defaults: UserDefaults = .standard) {
        if list.isEmpty { defaults.removeObject(forKey: savedKey) } else if let d = try? JSONEncoder().encode(list) { defaults.set(d, forKey: savedKey) }
    }
}
