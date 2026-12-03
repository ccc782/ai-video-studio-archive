Kimport QtQuick
import VECreator
import GeneralBiz

DebugSettingsGroupBase {
    default property alias items: flow.children
    property alias contentEnabled: flow.enabled
    dataHeight: flow.implicitHeight

    Flow {
        id: flow
        spacing: 10
        width: parent.width
        y: parent.dataY
    }
}