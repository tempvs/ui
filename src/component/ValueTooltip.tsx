import { useId, type ReactElement } from 'react';
import { OverlayTrigger, Tooltip } from 'react-bootstrap';

export default function ValueTooltip({ text, children }: { text: string; children: ReactElement }) {
  const id = useId();

  return (
    <OverlayTrigger
      trigger={text ? ['hover', 'focus'] : []}
      show={text ? undefined : false}
      placement="top"
      flip
      delay={{ show: 200, hide: 0 }}
      overlay={<Tooltip id={id}>{text}</Tooltip>}
    >
      {children}
    </OverlayTrigger>
  );
}
