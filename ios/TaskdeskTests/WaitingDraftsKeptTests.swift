import XCTest
@testable import Taskdesk

/// New tasks that did not start (Store.waitingDrafts, NewTaskView create()): the footnote promises "Reopen New task to
/// recover the saved draft", so a waiting draft must outlive the app (iOS ends it in the background, the person closes
/// it). A new Store, as the app makes at its next start, must still have it.
final class WaitingDraftsKeptTests: XCTestCase {
    @MainActor
    func testWaitingDraftOutlivesTheApp() {
        let live = Store.live
        defer {
            // Leave nothing behind, also once the list is saved somewhere, and give the app its own Store back.
            Store().waitingDrafts = []
            Store.live = live
        }
        let before = Store()
        before.waitingDrafts = []
        before.waitingDrafts.append(WaitingDraft(text: "Check the totals", id: "repro-waiting-1", projectId: nil,
                                                 error: "The task did not start: Offline"))

        // The app ends and starts again: a new Store.
        let after = Store()
        XCTAssertEqual(after.waitingDrafts.map(\.id), ["repro-waiting-1"],
                       "a New task that did not start is lost when the app ends: waitingDrafts lives only in memory")
        XCTAssertEqual(after.waitingDrafts.first?.text, "Check the totals")
    }
}
