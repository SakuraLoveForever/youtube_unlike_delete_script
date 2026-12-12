const assert = require("node:assert/strict");
const test = require("node:test");
const fs = require("node:fs");
const vm = require("node:vm");

const script = fs.readFileSync(fs.readdirSync(".").find(name => name.endsWith(".user.js")), "utf8");

function fixture() {
    const timers = new Map();
    let serial = 0;
    let menuClicks = 0;
    let removalClicks = 0;
    const element = () => ({
        children: [], style: {}, disabled: false,
        setAttribute() {},
        appendChild(child) { this.children.push(child); },
        click() { if (!this.disabled) this.onclick?.(); },
    });
    const body = element();
    vm.runInNewContext(script, {
        document: {
            body,
            createElement: element,
            getElementById: id => body.children.find(child => child.id === id),
            querySelectorAll: selector => selector.includes("playlist-video")
                ? [{ click() { menuClicks++; } }]
                : [{ innerText: "Remove", click() { removalClicks++; } }],
        },
        setInterval(fn) { fn(); },
        setTimeout(fn) { timers.set(++serial, fn); return serial; },
        clearTimeout(id) { timers.delete(id); },
        window: { scrollBy() {} },
        console: { log() {} },
    });
    return {
        buttons: body.children[0].children.filter(child => child.onclick),
        timerCount: () => timers.size,
        menuClicks: () => menuClicks,
        removalClicks: () => removalClicks,
        tick() {
            const [id, execute] = timers.entries().next().value;
            timers.delete(id);
            execute();
        },
    };
}

test("a cleanup cannot be started on top of an active run", () => {
    const f = fixture();
    const [slow, fast] = f.buttons;
    slow.click();
    fast.click();
    assert.equal(f.menuClicks(), 1);
    assert.equal(f.timerCount(), 1);
    assert.equal(slow.disabled, true);
    assert.equal(fast.disabled, true);
});

test("stop cancels the pending removal, and a later run can start", () => {
    const f = fixture();
    const [slow, fast, stop] = f.buttons;
    assert.ok(stop, "the panel has a stop button");
    assert.equal(stop.disabled, true);
    slow.click();
    stop.click();
    assert.equal(f.timerCount(), 0);
    assert.equal(f.removalClicks(), 0);
    assert.equal(stop.disabled, true);
    fast.click();
    f.tick();
    assert.equal(f.removalClicks(), 1);
});
