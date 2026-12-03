eimport QtQuick.Layouts
import VECreator
import GeneralBiz

DebugSettingsGroupBase {
    default property alias items: column.children
    property alias contentEnabled: column.enabled
    dataHeight: column.implicitHeight

    ColumnLayout {
        id: column
        spacing: 10
        width: parent.width
        y: parent.dataY
    }
}
