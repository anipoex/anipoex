import { Button } from "panelui-web/button";
import { Frame } from "panelui-web/frame";
import { Icon, Icons } from "@/components/ui/icon";
import { Loader } from "@/components/ui/loader";
import { Menu } from "@/components/ui/menu";
import { CATALOG_FOOTER } from "./constants";
import { useLocalCatalogSection } from "./hooks/use-local-catalog-section";

/** The gist that holds the shared local catalog, while GitHub is connected. */
export function LocalCatalogSection() {
  const section = useLocalCatalogSection();
  if (!section.visible) return null;

  return (
    <Frame>
      <Frame.Header>
        <Frame.Title>Local catalog</Frame.Title>
      </Frame.Header>
      <Frame.Panel>
        <Frame.Row>
          <Frame.Media>
            <Icon name={Icons.device} size={18} muted />
          </Frame.Media>
          <Frame.Content>
            <Frame.Title as="p">{section.title}</Frame.Title>
            <Frame.Description
              className={section.failed ? "text-destructive" : undefined}
            >
              {section.status}
            </Frame.Description>
          </Frame.Content>
          <Frame.Actions>
            {section.busy ? <Loader size="sm" /> : null}
            {section.menu ? (
              <Menu items={section.menu} align="end">
                <Button size="icon" variant="ghost" aria-label="More">
                  <Icon name={Icons.more} />
                </Button>
              </Menu>
            ) : section.picks ? (
              <Menu items={section.picks} align="end">
                <Button variant="outline" size="sm">
                  Pick…
                </Button>
              </Menu>
            ) : section.action ? (
              <Button
                variant="outline"
                size="sm"
                onClick={section.action.onPress}
              >
                {section.action.label}
              </Button>
            ) : null}
          </Frame.Actions>
        </Frame.Row>
      </Frame.Panel>
      <Frame.Footer>
        <Frame.Description>{CATALOG_FOOTER}</Frame.Description>
      </Frame.Footer>
    </Frame>
  );
}
