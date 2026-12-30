import { getCurrentLanguage } from '../../core/i18n/language-config.js?v=18';

const milestones = [
    [1, 'First Donation', 'প্রথম রক্তদান', 'fa-droplet'],
    [3, 'Rising Star', 'উদীয়মান তারকা', 'fa-star'],
    [5, 'Life Saver', 'জীবনরক্ষক', 'fa-heart'],
    [10, 'Blood Hero', 'রক্তদানের নায়ক', 'fa-medal'],
    [20, 'Club Champion', 'ক্লাব চ্যাম্পিয়ন', 'fa-trophy'],
    [30, 'Life Guardian', 'জীবনপ্রহরী', 'fa-shield-heart'],
    [40, 'Beacon of Hope', 'আশার আলো', 'fa-sun'],
    [50, 'Legacy Donor', 'কিংবদন্তি রক্তদাতা', 'fa-crown']
];

export function renderMilestones(root, total) {
    const bn = getCurrentLanguage() === 'bn';
    const number = value => value.toLocaleString(bn ? 'bn-BD' : 'en');
    const next = milestones.find(([count]) => count > total);
    const earnedCount = milestones.filter(([count]) => total >= count).length;
    root.querySelector('#donor-achievements-title').textContent = bn ? 'অর্জনসমূহ' : 'Achievements';
    root.querySelector('#achievement-summary').textContent = bn
        ? number(milestones.length) + 'টি ব্যাজের মধ্যে ' + number(earnedCount) + 'টি অর্জিত'
        : number(earnedCount) + ' of ' + number(milestones.length) + ' badges earned';
    const goal = next ? next[0] : milestones.at(-1)[0];
    const remaining = goal - total;
    const bar = root.querySelector('#milestone-bar');
    bar.max = goal;
    bar.value = Math.min(total, goal);
    root.querySelector('#milestone-title').textContent = next
        ? (bn ? 'পরবর্তী মাইলফলক: ' + next[2] : 'Next milestone: ' + next[1])
        : (bn ? 'সব মাইলফলক অর্জিত' : 'All milestones reached');
    root.querySelector('#milestone-count').textContent = next
        ? number(total) + ' / ' + number(goal)
        : number(milestones.length) + ' / ' + number(milestones.length);
    root.querySelector('#milestone-remaining').textContent = next
        ? (bn ? 'আরও ' + number(remaining) + ' বার রক্তদান বাকি'
            : number(remaining) + (remaining === 1 ? ' more donation' : ' more donations') + ' to earn this badge')
        : (bn ? 'মোট রক্তদান: ' + number(total) + ' বার' : number(total) + ' recorded donations');
    root.querySelector('#milestone-progress').hidden = false;
    root.querySelector('#donor-achievements').innerHTML = milestones.map(([count, en, name, icon]) => {
        const earned = total >= count;
        const upcoming = !earned && count === goal;
        const status = earned ? (bn ? 'অর্জিত' : 'Earned')
            : upcoming ? (bn ? 'পরবর্তী' : 'Next') : (bn ? 'এখনও অর্জিত নয়' : 'Locked');
        const stateIcon = earned ? 'fa-check' : upcoming ? 'fa-arrow-right' : 'fa-lock';
        const threshold = number(count) + (bn ? ' বার রক্তদান' : count === 1 ? ' donation' : ' donations');
        return `<li class="donor-achievement${earned ? ' earned' : upcoming ? ' next' : ''}">
            <span class="achievement-medal" aria-hidden="true">
                <i class="fa-solid ${icon}"></i>
                <i class="achievement-state fa-solid ${stateIcon}"></i>
            </span>
            <span class="achievement-caption">
                <strong>${bn ? name : en}</strong>
                <small>${threshold}<span class="sr-only"> · ${status}</span></small>
            </span>
        </li>`;
    }).join('');
}
