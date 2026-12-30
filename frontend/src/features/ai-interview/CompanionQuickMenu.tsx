import { createPortal } from "react-dom";
import type { RefObject } from "react";
import { Icon } from "../../ui/Icon";
import type { MascotState } from "./InteractiveMascot";
import { useCompanionQuickMenu } from "./useCompanionQuickMenu";
import "./companion-quick-menu.css";
import type { Energy } from "./companion-life";
import { lifeTitle } from "./companion-life";

const STATUS: Record<MascotState, string> = {
  idle: "Sẵn sàng", processing: "Đang xử lý", warning: "Cảnh báo", error: "Có lỗi", complete: "Đã trả lời xong",
};
interface Props {
  mascotRef: RefObject<HTMLButtonElement | null>;
  state: MascotState; visible: boolean; enabled: boolean; minimized: boolean; canMinimize: boolean; canHome: boolean;
  onActiveChange: (active: boolean) => void;
  onOpenChat: () => void; onToggleMovement: () => void; onHome: () => void; onMinimize: () => void;
  primaryLabel?: string; hint?: string;
  onFly?: () => void; canFly?: boolean;
  xp?: number; level?: number; energy?: Energy; sound?: boolean; play?: boolean; fine?: boolean;
  onEnergy?: (energy: Energy) => void; onSound?: () => void; onPlay?: () => void;
}

/** Non-modal popover: ordinary buttons and a real switch, so Tab remains native. */
export function CompanionQuickMenu(props: Props) {
  const menu = useCompanionQuickMenu(props);
  if (!props.visible) return null;
  return createPortal(
    <div ref={menu.layerRef} className="ai-companion-controls" data-motion={props.enabled ? "on" : "off"}>
      <button ref={menu.triggerRef} type="button" className="ai-companion-controls__trigger"
        aria-label="Menu điều khiển cáo" aria-haspopup="dialog" aria-expanded={menu.open}
        aria-controls={menu.present ? menu.id : undefined} title="Điều khiển trợ lý AI"
        onPointerEnter={() => menu.hoverStart(menu.triggerRef.current)} onPointerLeave={menu.hoverEnd}
        onFocus={menu.triggerFocus} onBlur={menu.triggerBlur}
        onClick={() => menu.open ? menu.close(true) : menu.show(true, menu.triggerRef.current)}
        onKeyDown={e => { if (e.key === "ArrowDown") { e.preventDefault(); menu.show(true, menu.triggerRef.current); } }}>
        <Icon name="more" size={20} />
      </button>
      {menu.present && (
        <section ref={menu.panelRef} id={menu.id} role="dialog" aria-label="Điều khiển trợ lý AI"
          className={"ai-companion-menu" + (!menu.open ? " ai-companion-menu--closing" : "")}
          aria-hidden={!menu.open || undefined} inert={!menu.open || undefined}
          onPointerEnter={() => menu.hoverStart()} onPointerLeave={menu.hoverEnd}>
          <span className="ai-companion-menu__arrow" aria-hidden="true" />
          <div className="ai-companion-menu__surface">
            <header className="ai-companion-menu__head">
              <span className="ai-companion-menu__avatar" aria-hidden="true"><Icon name="spark" size={25} /></span>
              <div className="ai-companion-menu__identity"><strong>Cáo Project Design</strong>
                <span className="ai-companion-menu__status" data-state={props.state}>
                  <i aria-hidden="true" />{STATUS[props.state]}
                </span>
              </div>
              <button type="button" className="ai-companion-menu__close" aria-label="Đóng menu điều khiển cáo" onClick={() => menu.close(true)}><Icon name="x" size={17} /></button>
            </header>
            <div className="ai-companion-menu__xp" aria-label="Cấp độ đồng hành">
              <span>Lv.{props.level ?? 1} • {props.xp ?? 0}{(props.level ?? 1) < 3 ? "/" + ((props.level ?? 1) === 1 ? 50 : 150) : ""} XP</span>
              <strong>{lifeTitle(props.xp ?? 0)}</strong>
              <span className="ai-companion-menu__xp-track" aria-hidden="true"><i style={{ transform: `scaleX(${Math.min(1, (props.level ?? 1) === 1 ? (props.xp ?? 0) / 50 : (props.level ?? 1) === 2 ? ((props.xp ?? 0) - 50) / 100 : 1)})` }} /></span>
            </div>
            <div className="ai-companion-menu__body">
              <button ref={menu.firstActionRef} type="button" className="ai-companion-menu__primary" aria-label={props.primaryLabel ?? "Mở trợ lý AI"}
                onClick={() => { menu.close(false); props.onOpenChat(); }}>
                <Icon name="message" size={18} /><span>{props.primaryLabel ?? "Mở trợ lý AI"}</span><Icon name="arrowRight" size={17} />
              </button>
              <div className="ai-companion-menu__group">
                <button type="button" role="switch" aria-checked={props.enabled} aria-label="Tự do chạy nhảy"
                  className="ai-companion-menu__switch" onClick={props.onToggleMovement}>
                  <Icon name="spark" size={18} />
                  <span className="ai-companion-menu__switch-copy"><strong>Tự do di chuyển</strong><small>{props.enabled ? "Đang bật" : "Đang tắt · nghỉ ở góc"}</small></span>
                  <span className="ai-companion-menu__track" aria-hidden="true"><span /></span>
                </button>
              </div>
              <div className="ai-companion-menu__group ai-companion-menu__actions">
                {props.onEnergy && <label className="ai-companion-menu__energy"><Icon name="spark" size={18} /><span>Màu năng lượng</span><select aria-label="Màu năng lượng" value={props.energy} onChange={e => props.onEnergy?.(e.target.value as Energy)}><option value="uef">Đỏ – Xanh UEF</option><option value="gold">Vàng Gold</option><option value="cyber">Tím Cyber</option></select></label>}
                {props.onSound && <button type="button" role="switch" aria-checked={props.sound ?? false} aria-label="Âm thanh" onClick={props.onSound}><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true"><path d="M4 9h4l5-4v14l-5-4H4Zm12-1q5 4 0 8m3-11q8 7 0 14" /></svg><span>Âm thanh · {props.sound ? "Bật" : "Tắt"}</span></button>}
                {props.fine && props.onPlay && <button type="button" role="switch" aria-checked={props.play ?? false} aria-label="Chơi với cáo" disabled={!props.canFly} onClick={() => { props.onPlay?.(); menu.close(false); }}><Icon name="heart" size={18} /><span>Chơi với cáo · {props.play ? "Bật" : "Tắt"}</span></button>}
                {props.onFly && <button type="button" disabled={!props.canFly} onClick={() => { menu.close(false); props.onFly?.(); }}><Icon name="spark" size={18} /><span>Bay thử / Giày ma thuật</span></button>}
                <button type="button" disabled={!props.canHome} title={!props.canHome ? "Đóng trò chuyện trước khi đưa cáo về góc" : undefined}
                  onClick={() => { menu.close(true); props.onHome(); }}><Icon name="pin" size={18} /><span>Về góc phải dưới</span></button>
                {props.canMinimize && <button type="button" onClick={() => { menu.close(true); props.onMinimize(); }}>
                  <Icon name={props.minimized ? "maximize" : "minimize"} size={18} /><span>{props.minimized ? "Hiện lại nhân vật" : "Ẩn tạm thời"}</span>
                </button>}
              </div>
              <p className="ai-companion-menu__hint">{props.hint} Bấm hai lần để bay, ba lần để xoa đầu. Đưa chuột ra ngoài để cáo tiếp tục đi dạo.</p>
            </div>
          </div>
        </section>
      )}
    </div>, document.body,
  );
}
