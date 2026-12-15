import XCTest
@testable import Taskdesk

/// New tasks that did not start wait in a list (NewTaskDrafts.swift, like web/newdraft.test.ts): a second failure never
/// replaces the first, and each empty New task opens with one, the project's own first. It stays on the list until
/// it is started or cleared, so opening New task and cancelling loses nothing (#3123).
final class NewTaskDraftsTests: XCTestCase {
    func testFailedStartsWaitAndComeBackOneByOne() {
        var list = [WaitingDraft(text: "Check the totals", id: "a1", projectId: "reports", error: "Offline"),
                    WaitingDraft(text: "Write the release notes", id: "b2", projectId: nil, error: "Offline")]
        XCTAssertEqual(WaitingDraft.first(list, project: "docs"), nil)
        XCTAssertEqual(WaitingDraft.first(list, project: nil)?.id, "a1")
        // Opened and cancelled: still there.
        XCTAssertEqual(list.map(\.id), ["a1", "b2"])
        // Started (or cleared): the next one comes.
        WaitingDraft.drop(&list, id: "a1")
        XCTAssertEqual(list.map(\.id), ["b2"])
        XCTAssertEqual(WaitingDraft.first(list, project: nil)?.text, "Write the release notes")
        WaitingDraft.drop(&list, id: "b2")
        XCTAssertTrue(list.isEmpty)
    }

    func testSavedWithoutTheError() throws {
        let d = try XCTUnwrap(UserDefaults(suiteName: "waiting-drafts-\(UUID().uuidString)"))
        WaitingDraft.save([WaitingDraft(text: "Check the totals", id: "a1", projectId: "reports", error: "Offline")], d)
        XCTAssertEqual(WaitingDraft.saved(d), [WaitingDraft(text: "Check the totals", id: "a1", projectId: "reports", error: nil)])
        WaitingDraft.save([], d)
        XCTAssertEqual(WaitingDraft.saved(d), [])
    }
}
