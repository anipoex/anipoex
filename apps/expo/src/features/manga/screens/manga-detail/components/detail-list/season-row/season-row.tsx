import { Frame } from "panelui-web/frame";
import { Badge } from "@/components/ui/badge";
import { Icon, Icons } from "@/components/ui/icon";

export interface SeasonRowProps {
  title: string;
  count: number;
  open: boolean;
  onToggle: () => void;
}

/** Opens or closes another season's chapters below it. */
export function SeasonRow({ title, count, open, onToggle }: SeasonRowProps) {
  return (
    <Frame.Row onClick={onToggle} aria-expanded={open}>
      <Frame.Content>
        <Frame.Title as="p">
          {title} <Badge>{count}</Badge>
        </Frame.Title>
      </Frame.Content>
      <Icon name={open ? Icons.collapse : Icons.expand} />
    </Frame.Row>
  );
}
