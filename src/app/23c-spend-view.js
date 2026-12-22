/* ══════════════════════════════════════════════════════════════════════════
   SPENDING - EVERY WAY MONEY MOVES, ON ONE SCREEN.

   It was in four places and none of them was the obvious one. What a plan
   costs was on Pricing. What the plan buys you was on Plan & usage. What AMV
   may spend on your behalf was a Settings pane three levels down. Whether a
   bank was connected at all was a different Settings pane beside it. Money is
   the thing people most want a single answer about, and AMV made them assemble
   it from four screens that did not reference each other.

   So this is the money section, and the rail entry that used to say Pricing
   says Spending. Prices come with it rather than staying behind: a plan's
   price and a plan's limits are the same decision, and splitting them is what
   produced a Pricing page that could disagree with the thing enforcing it.

   COMPOSED, NOT COPIED. The limits editor and the bank-link card are the exact
   panes Settings renders, called here with a redraw of their own. Re-typing
   either would have produced a second copy of the most consequential controls
   in the product, and the two would have drifted - which is the defect this
   screen was just built out of.
   ══════════════════════════════════════════════════════════════════════════ */



function renderSpendView() {
  /* SPENDING, AND ONLY SPENDING: what it is, this month, the switch, the
     limits - one centred column (Nov 27, owner). The three fact cards that
     sat above the pane were a second copy of it, their buttons pressing the
     pane's controls from a distance; they are gone, and the pane says each
     thing once (spending.js). */
  const vc = $('vc'); if (!vc) return;
  vc.innerHTML =
    '<div class="sv fi"><div class="vi spv">'
      + '<div class="spv-head">'
        + '<h2 class="spv-t">' + escH(T('Spending')) + '</h2>'
        + '<p class="spv-sub">' + escH(T('When you ask chat or Crew to buy something, this decides whether AMV may pay for it, and caps what it spends in a month.')) + '</p>'
      + '</div>'
      + '<section class="spv-sec" id="spv-limits"></section>'
    + '</div></div>';
  /* Drawn again in place when it needs to be (terms accepted, age given),
     the header above untouched. */
  const redrawPane = () => { const p = $('spv-limits'); if (p && typeof window._renderSpendingPaneNow === 'function') window._renderSpendingPaneNow(p, redrawPane); };
  try { _renderSpendingPane($('spv-limits'), redrawPane); } catch (e) { try { console.error('AMV: the spending pane could not be drawn', e); } catch (_) {} }
}


/* THE PLANS, AND NOTHING ELSE.

   What Upgrade opens. Every plan, the one you are on marked, one tap to the
   plan's own detail and checkout - and the comparison for whoever wants it.
   Centred, because it is the one screen in AMV that is a choice between a few
   equal things laid side by side. */
/* THE PLANS GRID IS FETCHED WITH SETTINGS (settings-panes.js, prefetched
   once the page is idle), with Billing and the plan page: only somebody
   comparing plans needs it, and moving it (~1.8KB gzipped) is what made room
   in the page for the Dec 8 study pieces rather than raising the ceiling
   again. This stand-in fetches it; the file's own renderPlansView replaces
   it as it loads. */
function renderPlansView() {
  _lazyScreen('settings-panes.js', renderPlansView, 'renderPlansView', 'Plans');
  _payTop('pl2-back');
}
try { window.renderPlansView = renderPlansView; } catch (e) {}
try { window.renderSpendView = renderSpendView; } catch (e) {}
