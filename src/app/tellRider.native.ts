import { Alert } from 'react-native'

/** Tells the rider something with a system alert. */
export const tellRider = (title: string, message: string) => Alert.alert(title, message)
